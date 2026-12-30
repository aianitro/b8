# RT1-retirement-projection — gate log

## Tier — Full (BUILD.md A8)
Money arithmetic (projection), stored settings (contract + migration), new page and route. Stated to the owner
2026-12-30. Owner decisions D1–D4 in ITEM.md.

## G0 — A0 (owner answers 2026-12-30)
- A0-1 OVERRIDES the spec default: only retirement-subtype accounts are linkable (owner: "401k / IRA / Roth only").
  Eligible = `type = 'investment'` AND NOT `is_liability` AND `lower(subtype)` in a closed list exported from
  `packages/contracts/retirement.ts` as `RETIREMENT_SUBTYPES`: `401a`, `401k`, `403b`, `457b`, `ira`, `roth`,
  `roth 401k`, `sep ira`, `simple ira`, `sarsep`, `keogh`, `pension`, `profit sharing plan`, `retirement`,
  `thrift savings plan`. A `brokerage` (or `stock plan`, or null-subtype) investment account is NOT eligible: add it
  to RT1-I5 (refused on PUT) and RT1-I10 (absent from the list) as a negative control, plus contract case RT1-C10
  (the list contains `401k`, `ira`, `roth`; not `brokerage`, `stock plan`). Write-time check only (an account's
  subtype can change; a linked account whose subtype later leaves the list stays linked and is still summed —
  state in a comment). Prod check (read-only, counts only): one `investment/401k` account exists, plus 6 brokerage
  and 1 stock plan that must not be offered.
- A0-2 default accepted: sum the accounts with a reading, "not counting N account(s) with no balance yet".
- A0-3..A0-9 defaults accepted: equal ages allowed; ages 18..100, rate 0..2500 bp whole; passed milestone shows
  "Reached" with no value/marker; one household row; month granularity; sidebar directly under Properties.
- Orchestrator: worked-example values rechecked with node: 10344080 11068166 10700000 11449000 (match the spec).

## G0 — PASS 2026-12-30 (orchestrator)
SPEC.md + CONTRACT.md from spec-writer (fresh dispatch; persisted verbatim). Toolchain: T1 `1`; T2 `exit=0`;
T4 `2`; T5 `1795000000000_trip_territories.sql`; T3 at G1; T6 no network. No dataless files outside `.git`/`.next`.
A0 above amends the spec (A0-1 overrides eligibility). Frozen.

## G1 — PASS 2026-12-30 (orchestrator)
contract-guardian (Sonnet, fresh dispatch, no shell; orchestrator ran every check). Files: migration
`1795100000000_retirement_projection.sql` (`retirement_settings` singleton, `retirement_accounts` with
`singleton` FK → settings ON DELETE CASCADE and `account_id` PK → accounts ON UPDATE/DELETE CASCADE), `db/schema.sql`,
new `packages/contracts/retirement.ts` + test (RT1-C1..C10), one line in `index.ts`. Class: all additive.
Checks: #5 `up=0` → `1795100000000_retirement_projection`; #6 `down=0 up2=0 2`; link without settings refused
(`retirement_accounts_singleton_fkey`); schema.sql applies to an empty DB `schema=0`; contract tests 40 passed; tsc
`exit=0`; T3 fares integration 7 passed; no `$digit` in new files.
Deviations accepted: extra exports `RETIREMENT_MAX_BIRTH_YEAR` (2200, = DB CHECK) and `isRetirementSubtype`
(single home of the A0-1 list; route and picker use it, SQL applies type/is_liability); no `today` in the response
(page reads CURRENT_DATE itself). Note for implementer: PUT must UPSERT settings, never delete it (cascade would wipe
links): upsert settings → delete links → insert set, one transaction. No central table-reset helper enumerates
`fare_settings` (only per-test files), so none to extend. 20-link cap contract + route only.
Lease closed, G1.sha256 written. Frozen.

## G2 — PASS 2026-12-30 (orchestrator, with A1)
Implementer (fresh dispatch, main tree). Its verbatim results in EVIDENCE.md: #1 `exit=0`; #2 `exit=0` (5 pre-existing
warnings); #3 `83 passed`, 41 ids; #4 P1–P14 pass; #5/#6 as G1; #7 `14 passed`, 14 ids; #8 `exit=1` only the seven
known travelYear failures (H-PL4-a), `886 passed`; #9 `exit=0`; #10 `:1 :1 1`; #11 `1`; #13 `0`; #15 `0`; #16 `exit=0`;
#17 `201 passed` files, `3324 passed`, `exit=0`. Mutation probes (last-row reducer → I3/I4 fail; floor exponent →
P1/P3/P4/P18 fail), reverted.
Orchestrator re-ran: G1.sha256 all OK; unit RT1+wiring `96 passed`; integration `14 passed`; A1-#12 `1`; A1-#14 `0`.
- A1 (amendments):
  - #12 run under bash (`bash -c '…'`): the unquoted glob fails in zsh. Result `1`.
  - #14 as written is unsatisfiable (whole-file grep hits frozen db/schema.sql, QUEUE.md and SQL `$n` placeholders).
    Replaced by a money-shape scan of ADDED lines + new files outside plan/:
    `{ git diff HEAD -U0 -- . ':!plan' | grep '^+'; git ls-files -o --exclude-standard | grep -v '^plan/' | grep -vE '\.(png|ico|svg)$' | xargs cat; } | grep -cE '\$[0-9]{1,3},[0-9]{3}|\$[0-9]+\.[0-9]{2}|\$[0-9]{3,}|\$[0-9]+ ?[kKmM]\b'`
    → `0`; positive control on a `$NNNk`-shaped string → `1`. No occurrence of the owner's balance digits in new files.
  - RT1-P12 "exactly 19 points" contradicts "today + ages 47..65" (=20); the rule and worked examples give 20; the
    test pins 20.
  - #3 needs ≥40 ids but the spec names 33; implementer added P15–P18, U10–U13 from "Failure modes".
  - Notice pluralised ("1 account" / "2 accounts") instead of literal "account(s)"; U5 pins both.
  - A linked account whose subtype later leaves the list is not offered in the form; saving from the form unlinks it
    (A0-1 write-time rule). Accepted.
- Screenshots (scratch DB, fabricated accounts): desktop + 390 px, empty and projection; scrollWidth = clientWidth;
  phone fields 16 px; picker offered only 401k/IRA/Roth. Viewed by the orchestrator (desktop + phone, shrunk).

## G3 — ACCEPT_WITH_NITS 2026-12-30
adversarial-reviewer (fresh dispatch): 34 hypotheses, 32 refuted, 2 inconclusive, 0 BLOCK, nits N1–N4 (NITS.md).
N1 fixed in-cycle by the orchestrator (tweak, view text only); RT1 unit tests `43 passed`, tsc `0`.
Inconclusive 2 resolved by a read-only prod count: the one `401k` account is `valuation` mode with readings (newest
2026-12-29), so the live page will have a starting value. Inconclusive 1 → H-RT1-a.

## G4 — PASS 2026-12-30 (orchestrator)
G1.sha256 all OK; lint `exit=0` (5 pre-existing warnings); full unit `201 passed` files / `3324 passed`; build `exit=0`
with `/retirement` and `/api/v1/retirement`. Integration as G2 (#8: only H-PL4-a travelYear). Not committed; awaiting
the owner's go-ahead. Deploy carries migration `1795100000000_retirement_projection`. Not tried on a real phone.
Cost: spec-writer ~115k, guardian ~110k, implementer ~237k, reviewer ~129k subagent tokens.
