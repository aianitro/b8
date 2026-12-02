# GATES — P8-42e2-loyalty-redemptions

## Pre-G0 — scope (2026-12-01, owner)
- Spec-writer proposed A only (redemption records). Owner chose A+B+D together (redemptions, price intake from
  mail and cash-rate screenshot, typed elite target); charge matching split to 42e2c. Follow-up answers recorded
  in SPEC.md amendments.

## G0 — PASS (2026-12-01, orchestrator)
- Prerequisites measured: T1 `1`; T2 `0,0,0,0,0,true,true` (head `1793300000000_loyalty_segments`); T3 unit 125 / 1487
  and T4 lint exit 0, 0 errors, 5 warnings and T6 tsc exit 0 — measured today on the same code (P8-42e1c G2/G4 and
  the `b539a15` commit hook; HEAD unchanged since); T5 block #4 on the unmodified tree → `0 436 1`, `dom=01`;
  T7 `0`, HEAD `b539a15`; T8 `0`; T9 `0`; T10 `1 1 1 1 1`; T12 `01`; T13 `Tests  9 passed (9)`; T14 `ok` + eight hex.
- All fenced blocks (#4, #10, #11, #12, #14) pass `bash -n`. Dry runs on today's tree: #10 prints zero changes and
  `removed_outside_allowlist=0` for both reader tests; #11 prints `OK scope`, `FAIL migrations … 0` and `FAIL models`
  (no files yet — fails for the right reason), the other four OK; #12 prints all four OK lines with a 288-line region.
  The #12 removal allowlist anchors and the #10 allowlist anchors exist at HEAD.
- A0 (command 14 line count) and A1 (#10 now protects the balance read's `READ_SCHEMA` pins). A1 proven: deleting one
  `READ_SCHEMA` pin line makes #10 print `removed_outside_allowlist=1`; file restored, shasum identical.
- Spec frozen. G1 needed: one migration (two new tables), `db/schema.sql`, new exports in `packages/contracts/loyalty.ts`.

## G1 — PASS (2026-12-01, contract-guardian; orchestrator checks)
- Files: `migrations/1793400000000_loyalty_redemptions.sql` (two tables; D3 by insert/update triggers on stays and
  segments plus a same-transaction backfill; delete/truncate triggers keep flight redemptions in step), `db/schema.sql`,
  `packages/contracts/loyalty.ts` (additive exports, three new `*ResponseSchema`), `packages/contracts/loyalty.test.ts`
  (`toBe(13)` → `toBe(16)` only). CONTRACT.md written.
- Checks: tsc `exit=0`; contracts test `9 passed (9)`; booking/screenshot contract pins green; migrate up clean;
  command 14 prints the nine expected lines; carried loyalty integration 14 files / 123 tests green with the triggers,
  command 15 shape `0,0,0,0,0,0,0` afterwards.
- One fix cycle: the migration timestamp in two added comments tripped #11's figure scan; reworded by the guardian;
  #11 now `OK scope`, `OK one migration`, `OK no figures`, `OK no clock calls`.
- A2: missed pin `loyaltyFlightContract.test.ts` T42e1b-U12 (response list by name) — implementer edits the list
  only; #10 and #11 extended. Proven on a scratch edit: correct edit → `removed_names=13 readded_names=16`, test 3/3;
  a dropped name → `readded_names=15`; file restored, shasum identical.
- Guardian readings carried to the implementer: `instrument_id` UNIQUE, so linking an instrument held by an unlisted
  redemption moves the link (null old holder, set new, one transaction; 23505 → 400); `hasMore: true` needs exactly
  100 entries in fixtures; listed-ness and hotel-only targets are route rules.
- Contract digests (sha prefix) at freeze: loyalty.ts 06d53581d10c, schema.sql f91c81932220, migration d68c709b3aaf,
  loyalty.test.ts 6e77704cedf8. Lease closed.

## G2 — PASS (2026-12-01, orchestrator re-run; amendments A3–A5)
- Implementer (one rate-limit interruption, resumed) reported three mismatches, each a spec gap: #3 (two UI pins on
  the `<TravelBoard …/>` mount), #4 (five route-count pins `toHaveLength(20)`), #11 (clock scan matched the mandated
  `console.log('OK H1-H19')` test line by text). Recorded as A3, A4, A5. The seven one-line pin moves were applied by
  the orchestrator with `sed` exactly as A3/A4 state (mechanical; checked by the extended #10).
- M1–M15, M17–M20 implementer-run in EVIDENCE.md (M7 by disabling the D3 triggers in the throwaway DB; triggers
  re-enabled, `tgenabled=O`). M16 (orchestrator, under the lease): `cashPrice: z.number()`, the pair refine forced
  true, `LOYALTY_ELITE_TARGET_MAX_NIGHTS = 366` → each fails T42e2-U1; each restore shasum identical; 2/2 after.
  Lease closed.
- Disclosure from the implementer: the first M17a run, before its fake `fetch` was added, may have sent one request
  to the default model host carrying only a fabricated key canary and fabricated image bytes. Both test SDK subclasses
  now pass a throwing `fetch`.
- Re-run, dataless 0, contract digests equal to the G1 freeze: 1 `exit=0`; 2 `exit=0`, 0 errors 5 warnings;
  5 `9 passed (9)` / `9`; 6 `2 passed (2)` / `2`; 7 `2 passed (2)` / `2`; 8 `1 passed (1)` / `1`; 9 `9 passed (9)`;
  10 all thirteen lines as expected (R=13, R+3=16; reader tests `removed_outside_allowlist=0`, new key 2 and 4);
  11 seven OK lines; 12 four OK lines; 13 `exit=0 1 1 0`; 3 `128 passed (128)` / `1492 passed (1492)`;
  4 `0 445 1`, `dom=01`; 15 `0,0,0,0,0,0,0`; 14 `t t down=0 f f up=0 t t t`; 15 `0,0,0,0,0,0,0`.

## G3 — ACCEPT_WITH_NITS (2026-12-01, REVIEW-1.md)
- No BLOCK. Nits N1–N4 in NITS.md.
- I-1 run: `git diff -U0 HEAD -- apps/web/lib/loyaltyReader.ts | grep …` → hotel never-report list lost "a price",
  "a rate", gained "a tax, a fee, an amount charged"; flight list lost "a price" only; every other HEAD item kept.
- I-2 run: `node_modules/@anthropic-ai/sdk/client.js:111 this.fetch = options.fetch ?? Shims.getDefaultFetch();` —
  the injected throwing `fetch` is used; no socket from the faked clients.
- N1 fixed by the orchestrator (one guard each in loyaltyFlightRead.ts:422 and loyaltyBookingRead.ts:414): tsc exit 0;
  loyalty integration 15 files / 132 tests green.

## G4 — PASS (2026-12-01, orchestrator)
- After the N1 fix, dataless 0: #11 seven OK lines; #12 four OK lines; 3 `128 passed (128)` / `1492 passed (1492)`;
  4 `0 445 1`, `dom=01`; 15 `0,0,0,0,0,0,0`; `npm run build` exit 0 (the four new routes and /travel listed);
  lint exit 0, 0 errors 5 warnings (re-run after the fix); migrate down/up round-trip clean (#14 at G2, migration unchanged since — digests equal to the G1 freeze).
- No ledger read (#11 `OK no ledger`; routes `no-transaction-data`); fabricated `ZQ42E` data; figure scan clean.
