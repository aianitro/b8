# FW1-fare-watch — gate log

## Tier — Full (BUILD.md A8)
Outbound surface (SerpApi Google Flights from the daily job), migration + contracts, push alerts,
price comparisons. Stated to the owner 2026-12-24. Owner decisions D1–D4 in ITEM.md.

## G0 — PASS 2026-12-24 (orchestrator), dispatch held
SPEC.md from spec-writer (fresh dispatch; no Write tool, persisted verbatim). Owner questions 1–5 in
SPEC are non-blocking defaults (cap 200, strict "below", self-built Google Flights link, 330-day
horizon and cadence bands, server env after merge) — put to the owner 2026-12-24.
Toolchain: T1 `1`; T4 `1`; T5 `0`; T6 port 3198 free (gift script baseline to be measured before G2,
tree not quiet); T7 exit 0; T8 `0`; T10 exit 0 / `6`; #25 H26 row `1`; scheduler order
runLoyaltyAlertsDaily (110) < runDailyDigest (152). T2/T3 at G1.
- A0a #28 as written is vacuous-failing: it greps whole files, and `db/schema.sql` already matches
  (migration numbers, a byte cap), and the spec's own C9 expects `$1,234`. Replaced by: added lines of
  tracked non-test ts/tsx/mjs/sql plus untracked non-test, non-fixture source, migration ids masked
  (`1[0-9]{12}(_name)?` → MIGRATION), same pattern, expect `grep-exit=1`; and untracked test files and
  fixture JSON checked only for `[A-Za-z0-9]{32,}`, expect `token-exit=1`. Script text: see below.
  Negative control (`"$12,345.00"` in a new .ts) caught; migration name masked. Fails today only on the
  concurrent MR1 session's untracked `packages/contracts/mortgageRates.ts` (not FW1's).
```
{ git diff -U0 HEAD -- '*.ts' '*.tsx' '*.mjs' '*.sql' ':!*.test.ts' | grep -E '^\+[^+]'
  git ls-files -o --exclude-standard | grep -vE '^plan/|\.test\.ts$|/fixtures/' | grep -E '\.(ts|tsx|mjs|sql)$' | xargs cat 2>/dev/null
} | sed -E 's/1[0-9]{12}(_[a-z_]+)?/MIGRATION/g' | grep -nE '[0-9]{1,3}(,[0-9]{3})+|\$[0-9]+[.,][0-9]|[0-9]{6,}|[A-Za-z0-9]{32,}'; echo "grep-exit=$?"
git ls-files -o --exclude-standard | grep -E '\.test\.ts$|/fixtures/.*\.json$' | xargs grep -nE '[A-Za-z0-9]{32,}' 2>/dev/null; echo "token-exit=$?"
```
- HOLD: a second Full task (MR1-refinance-rates, another session) is live in this working tree. FW1's
  Block S and #28 would flag its files and vice versa. G1 not dispatched until the owner chooses.
Frozen.
- Owner 2026-12-24: wait for MR1 to merge before G1 (no worktree); keep all spec defaults (cap 200,
  strict below, month plans sample the 7th/14th/21st, nights default 7).
- Owner 2026-12-24 later: "go ahead with the pipeline" while MR1 is still uncommitted in the main tree →
  FW1 runs in worktree `~/b8-wt/fw1` (branch `fw1-fare-watch` off `e1f794c`, outside iCloud, `npm ci`
  done, `.env.local` copied, no SERPAPI/FARE_WATCH vars). The scope-guard hook resolves the root from
  the session cwd (main tree), so it does NOT police the worktree: contract freeze is held by sha256
  digests recorded at G1 and rechecked at G2/G4. Block S and #28 run inside the worktree only.
  Shared file with MR1: `apps/web/lib/giftSurfaceRegistry.ts` (merge at the end).

## G1 — PASS 2026-12-24 (orchestrator)
contract-guardian (Sonnet, fresh dispatch, worktree). Files: migration `1794500000000_fare_watch.sql`,
`db/schema.sql`, `packages/contracts/fares.ts` (+ `fares.test.ts`), `index.ts` one line, five fixtures
under `apps/web/lib/fares/fixtures/`, CONTRACT.md. Class additive (six new tables, nothing altered).
Results on fresh `b8_fw1_throwaway`: #2 `0`; #4 1 file / 248 tests; web tsc 0; #7 applied
(`1794500000000_fare_watch` listed); #8 `6`; #9 Block A exactly as specified; #10 Block B
`down=0 1|0 up=0 0`; #29 `42` / `6` / `30`; T2 `6`; T3 plansTrip 17/17 green.
Deviations accepted (CONTRACT.md): `fareAddDays` naming; extra pure exports (`parseFareCap` shared by
route and job, `fareDaysBetween`, `fareCadenceDays`, `fareIsLowLevel`, `normalizeFareAirport`,
`FareAlertDealSchema`, `FARE_HISTORY_LIMIT`); calendar helpers restated (placePlans keeps them private);
extra DB CHECKs; regex CHECKs on joined airport text.
- A1 (spec conflict, resolved for C8/R8): Q4's "an open deal closes when a later ok check has a strictly
  higher price" applies to `new_low` only. A `target` deal closes only when the price is no longer below
  the target; a `price_level` deal only when the level is no longer `low`. C8 and R8 already say so.
- A1b C5 example corrected by the guardian: the "month 2028-02 within 330 days" case uses today
  `2027-03-21` (2028-02-07, -14 in; -21 out) plus a day-plan pair at 330/331 days.
- A0b #28 tightened (A0a false positives on fares.ts `2147483647` = INT32 max, and a 33-letter
  identifier in fares.test.ts): INT32 max masked; the token rule needs a 32+ run with BOTH a digit and a
  letter (perl). Clean on the tree (`grep-exit=1`, `token-exit=1`); negatives (`"$12,345.00"`, a mixed
  34-char token in a .ts and in a fixture) caught. Script: scratch `c28wt.sh`, text below.
```
TOK='\b(?=[A-Za-z0-9]*\d)(?=[A-Za-z0-9]*[A-Za-z])[A-Za-z0-9]{32,}\b'
{ git diff -U0 HEAD -- '*.ts' '*.tsx' '*.mjs' '*.sql' ':!*.test.ts' | grep -E '^\+[^+]'
  git ls-files -o --exclude-standard | grep -vE '^plan/|\.test\.ts$|/fixtures/' | grep -E '\.(ts|tsx|mjs|sql)$' | xargs cat 2>/dev/null
} | sed -E 's/1[0-9]{12}(_[a-z_]+)?/MIGRATION/g; s/2147483647/INT32_MAX/g' | perl -ne "\$f=1, print if /[0-9]{1,3}(,[0-9]{3})+|\\\$[0-9]+[.,][0-9]|[0-9]{6,}|$TOK/; END { exit(\$f ? 0 : 1) }"; echo "grep-exit=$?"
git ls-files -o --exclude-standard | grep -E '\.test\.ts$|/fixtures/.*\.json$' | xargs perl -ne "\$f=1, print \"\$ARGV: \$_\" if /$TOK/; END { exit(\$f ? 0 : 1) }"; echo "token-exit=$?"
```
Contract digests in `G1.sha256` (migration, schema, fares.ts, fares.test.ts, index.ts, fixtures);
rechecked at G2 and G4 with `shasum -a 256 -c`. Lease closed. Contracts frozen.

## G2 — PASS 2026-12-24 (orchestrator reran, worktree)
implementer (fresh dispatch). EVIDENCE.md by the implementer; orchestrator reran: G1 digests 10/10 OK;
#1 0; #3 0; #4+#5+#6+#15 12 files / 535 tests; #13 71 files / 656 tests (implementer saw one PL1-I6
load timeout on a first run, green alone and on rerun); #14 172 files / 2299 tests (pre-FW1 by
subtraction 169 / 2031); #16 `OK H1-H27`, exit 0; #18 one line `fareWatch.ts`; #19 exit 0, two new
ƒ routes + four place-plan routes; #20 `FAREWATCH OK desktop` / `phone`, exit 0, docs/ clean;
#21/#23/#24 `grep-exit=1`; #22 serpApi.ts ×2; #25 1/1/1; #26 0; #27 import + call only, order
111 < 116 < 158; #28 (A0b) `grep-exit=1` `token-exit=1`.
- A2 Block S (#17) uses `git status --porcelain -uall` (a new untracked dir collapses to one line,
  as PL2b A0a): prints nothing, `grep-exit=1`.
Implementer deviations accepted: harness place name 60 chars (DB cap); prices via contract
`formatFarePrice` (C9 forbids Intl); FareWatchDialog ~260 lines (four-component limit); overlap message
dialog-only (no summary field); dashboard fare read `.catch(() => [])` hides the card on failure.
Orchestrator screenshot notes for G3: dialog Save is filled blue vs the page's outlined Save; "Check
failed" / "No fares found" render monospace.

## G3 — ACCEPT_WITH_NITS 2026-12-24 (REVIEW-1.md), returned for in-cycle fixes by owner decision
adversarial-reviewer (fresh dispatch): 30 hypotheses, no BLOCK, nits N1–N6. Orchestrator ran the
inconclusive item: parser gives `stops 10` for ten layovers; the DB refuses it
(`fare_checks_stops_range`). N1 CONFIRMED.
Owner 2026-12-24: (1) stale deals CLOSE automatically; (2) fix all nits now.
- A3a (contract, G1 reopened): `parseSerpResponse` — `stops` above 9 (or not a safe integer) is NULL,
  never out of the DB range; U+0000 removed from airline names and the price level before trimming/cutting
  (an all-NUL string is treated as absent). New C7 cases for both. No schema change.
- A3b (N2, owner): an open deal whose `search_key` is not among the watch's CURRENT search keys (planner
  over CURRENT_DATE, today's home airports, the watch as stored) is closed (closed_at = now(), never
  alerts). Done (i) in the daily step for every watch BEFORE the key/cap checks — so it runs even with
  no key — and before the push step, and (ii) synchronously on watch PUT (replace) and on settings PUT
  (home airports change every watch's keys). Bell card, summary `Deal` mark and pending notices then only
  see current deals; pending notices additionally exclude a plan whose date has passed (as the card).
  Tests: new R13 (date passed → closed, no push), R14 (watch edit → old-key deal closed at once, new key
  unaffected), R15 (home airports change closes), all with stub fetch and a guard that no request is sent
  by the closing itself.
- A3c (N1 store half): a failed store write after a send logs its own fixed line (`fare check not
  stored`) and is counted separately from search failures in the run summary line.
- A3d (N3): dashboard fare-read catch logs one fixed line with the error class, as places/page.tsx.
- A3e (N4): R3's current-month branch seeds so a remaining 14th/21st exists on any real date (via SQL on
  the cadence state or plan date, not the clock), asserting a concrete call count.
- A3f (N5, N6): dialog Save uses the page's outlined Add style; `font-mono` only on the price, the words
  "Check failed" / "No fares found" in the body font.
- A3g (reviewer's unraised note): if the dialog's GET fails for a watched plan, the dialog shows a fixed
  error and no form (never a blank form that would replace the watch); with the key unset an existing
  watch can still be turned off.
Scope: no new files beyond tests already listed; Block S unchanged (A2).

## G1 (cycle 2, A3a) — PASS 2026-12-24 (orchestrator)
contract-guardian (Sonnet, fresh). fares.ts: `withoutNul`, `stopCount` (0..9 else null); fares.test.ts +3
blocks. #4 251 tests; N1 one-liner now `stops null`; #2 `0`; C9 word scan on fares.ts `grep-exit=1`;
#28 (A0b) `grep-exit=1` `token-exit=1`. Only fares.ts and fares.test.ts digests changed; G1.sha256
re-recorded. Lease closed.

## G2 (cycle 2, A3b–A3g) — PASS 2026-12-25 (orchestrator reran, worktree)
implementer (fresh dispatch); mutation probes per fix reported in EVIDENCE.md "Cycle 2". Orchestrator:
digests 10/10 OK; #1 0; #3 0; #17 (A2) `grep-exit=1`; #21/#23/#24 `grep-exit=1`; #26 0; #28 (A0b)
`grep-exit=1` `token-exit=1`; #13 71 files / 661 tests; #14 172 files / 2305 tests; #19 exit 0; #20
`FAREWATCH OK desktop` / `phone`; #16 `OK H1-H27`. Failed-read dialog screenshot checked (fixed text,
no form).
Implementer notes: Turn off also shown with no home airports (same path as A3g, accepted); R9's last
step changed to A3b's behaviour; R3 shifts CURRENT_DATE through a test-only `@/lib/db` mock (SQL does
the shift). Known limit (to G3): a run that loaded its searches before a concurrent watch edit
committed can record one old-key deal and announce it once; the next run closes it.

## G3 (cycle 2) — ACCEPT_WITH_NITS 2026-12-25 (REVIEW-2.md)
adversarial-reviewer (fresh dispatch), delta A3a–A3g: 23 hypotheses, no BLOCK. N1 CONFIRMED (a run
that loaded its searches before a concurrent watch/settings edit opens one deal on the superseded key
and announces it); N2 (R14/R15 refused-PUT checks cannot fail: the refusal fires before the close).
- A4 (orchestrator, N1): `runFareWatchDaily` calls `closeStaleFareDeals()` again right before
  `announce()` (one line + comment, `apps/web/lib/fareWatch.ts`). New FW1-R16: the stub fetch commits a
  watch PUT (nights 7→9) while the old search is out, then answers below target → check stored, target
  deal opened then closed, no push, empty bell, no Deal mark. fareRun.test.ts 21/21; mutation probe
  (line removed) → R16 fails; restored (`grep -c` 1).
- N2 left open (NITS.md).

## G4 — PASS 2026-12-25 (orchestrator, worktree, whole repo)
Digests 10/10 OK; #1 0 (after fixing R16's stub type: an async stub must return a Response); #2 `0`;
#3 0; #17 (A2) `grep-exit=1`; #18 `fareWatch.ts` only; #21/#23/#24 `grep-exit=1`; #26 0; #28 (A0b)
`grep-exit=1` `token-exit=1`; #13 71 files / 662 tests; #14 172 files / 2305 tests; fareRun 21/21;
#19 exit 0, both fare routes; #20 `FAREWATCH OK desktop` / `phone`, docs/ clean; #16 `OK H1-H27`.
Open nits: NITS.md (N2, R1-a, R1-b, owner checks).
Cost: subagent tokens about 1.3M over eight dispatches (spec-writer, web-fetch, contract-guardian ×2,
implementer ×2, adversarial-reviewer ×2); both implementers were the largest share.
Landing: branch `fw1-fare-watch` fast-forwards origin/main from `e1f794c` (MR1 still uncommitted in the
main tree). Push only on the owner's go-ahead; deploy carries migration `1794500000000_fare_watch`.
