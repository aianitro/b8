# P8-42i — gate log

## G0 — spec gate — PASS 2026-12-07

Spec drafted by spec-writer; orchestrator amendments A0.1–A0.7 appended to SPEC.md.

Toolchain prerequisites (run by the orchestrator, 2026-12-07):
- T1 `psql -d b8_p42a_throwaway -tAc "select count(*) from loyalty_memberships"` → `0` (the table exists); last migration `1793700000000_loyalty_alerts` = newest file in `migrations/`.
- T2 `git cat-file -t b18a610` → `commit`.
- T3 `npm test | tail -8` → `Test Files  137 passed (137)`, `Tests  1508 passed (1508)`.
- T4 `npm run lint` → `exit=0`, `5 problems (0 errors, 5 warnings)`.
- T5 block #4 → `0 475 0`, `dom=07`.
- T7 non-plan dirty files → `0`. T8 dataless files → `0` (apps/web, packages, migrations, db, node_modules depth 2). T9 env count → `0`.
- T10 no `T42i` test and no `lib/domain/loyaltyBalances*` exist yet.
- T12 `node --check apps/web/scripts/gifts-surface-check.mjs` → `exit=0`.

Vacuity runs on the unmodified tree (under bash):
- #8 → `done`; after a whitespace edit at line 3 of `apps/web/lib/loyalty.test.ts` → `hunk 3-3 outside the allowed ranges` / `FAIL apps/web/lib/loyalty.test.ts` (reverted, tree clean).
- #9 → `OK contracts untouched`, `OK scope`, `OK no clock`.
- #10 → `OK removed headings` and `OK removed components` do NOT print today (headings in `LoyaltyScreenshotDue.tsx:27`, `LoyaltyEliteSection.tsx:87`); `OK add forms intact` prints. Found here: a comment in carried `LoyaltyInboxReadPanel.tsx:15` and zsh glob failure → A0.1–A0.3.
- #12 → `OK registry line` prints; `OK script tabs` does not today (expected).

Checklist: commands literal and deterministic (the age uses a fixed `today` in tests and Postgres `CURRENT_DATE` in integration); every referenced script/path exists or is named as created by the task (T10); non-goals specific; contracts "none" with a fact-by-fact table; conventions state sign, rounding, exclusions, null; negative controls for every prose rule (25 rows); failure modes enumerated; 17 mutations required as evidence.

Frozen: `touch plan/tasks/P8-42i-travel-balances-table/.frozen`.

## G1 — contract gate — n/a (contract surface untouched)

## G2 — build gate — PASS 2026-12-07 (cycle 0)

Run by the orchestrator on the uncommitted tree, fenced blocks under bash (A0.1), Anthropic vars unset. Verbatim result lines:
- #1 `exit=0`
- #2 `exit=0`, `✖ 5 problems (0 errors, 5 warnings)` (baseline 5)
- #3 `Test Files  139 passed (139)`, `Tests  1512 passed (1512)` (B+2, T+4)
- #4 `0 477 0`, `dom=07` (I+2)
- #5 `Tests  1 passed (1)`, `1`
- #6 `Tests  3 passed (3)`, `3`
- #7 `Tests  2 passed (2)`, `2`
- #8 `done`
- #9 `OK contracts untouched`, `OK carried code unchanged`, `OK scope`, `OK no clock`, `OK no figures`
- #10 `OK removed headings`, `OK removed components`, `OK add forms intact`, `OK expiry phrase source`
- #11 `exit=0`
- #12 `OK registry line`, `OK script tabs`, `OK script no old headings`
- #13 `27`

`git status --short` reviewed line by line: every path inside #9's scope; `AGENTS.md` and `next.config.ts` clean; 0 dataless files. Evidence bundle present (EVIDENCE.md: mutations M1–M17, deleted-file map, hydration note, live HTTP script `OK H1-H22`, 14 screenshots outside the repo).

Orchestrator rulings on the implementer's reported conflicts:
- R1 (phone row line 1 for a non-first member shows the member name, not the program): follows frozen U3(d). Raised to the owner as a design question; not a defect against the spec.
- R2 (`LoyaltyProgramCard.tsx` deleted, edit panel moved to `LoyaltyProgramEdit.tsx`): inside #9's scope regex; the stale comment in carried `LoyaltyListEditor.tsx` is a nit.
- R3 (Trips `Nothing here yet.` via CSS `peer-empty`, not browser-checked when sections exist): handed to G3 as a hypothesis to test.

## G3 — adversarial gate — ACCEPT_WITH_NITS 2026-12-07 (cycle 0)

REVIEW-1.md: 16 hypotheses, 0 BLOCK, nits N1–N6 → NITS.md, 4 INCONCLUSIVE. Amendment **A1**: H21's `'$'+AMOUNT` negative check runs over `/travel` markup with `<script>` elements removed (N1); accepted because an RSC chunk id `$<digits>` inside inlined page data collides with the fabricated amount, and rendered text, where a formatted amount would appear, is still checked.

INCONCLUSIVE items, run by the orchestrator:
1. `git diff b18a610 -U0 -- <the eight moved lib/*Ui tests> | grep -E '^-.*expect\('` → 46 removed lines, each about Expiry watch, Elite progress, Needs a screenshot, Certificates ordering or the page JSX regex. The facts that survive the move are re-asserted in `lib/loyaltyBalancesUi.test.ts`: rule months on both rows of the two-member program (361-363), `Last activity`, `Expected by`, `Showing the soonest findings only.` (×2), `Update from screenshot` (×3), `Certificates &amp; credits` (×2). No loosened pin. CLOSED.
2. Phone Trips screenshot (sections present): no `Nothing here yet.` visible above the sections; the line is below the fold → confirmed from the built CSS at G4.
3. Phone Certificates screenshot: the label fits its pill at 390 px, edge to edge. CLOSED (N3 stays a nit).
4. Production build → G4.

## G4 — integration gate — PASS 2026-12-07

- `npm test` → `Test Files  139 passed (139)`, `Tests  1512 passed (1512)`.
- `(cd apps/web && npx tsc --noEmit --incremental false)` → `exit=0`. `npm run lint` → `exit=0`, 0 errors, 5 warnings (G2 run; no source edit since).
- `npm run build` → `exit=0`; `/travel` listed as `ƒ` (dynamic). Closes INCONCLUSIVE 4 (the optional `searchParams` default passes Next's route types).
- Integration suite: `0 477 0` at G2; the tree has had no source edit since G2 (only `plan/`), so it stands.
- Migration round-trip: n/a. #9 `OK contracts untouched` proves no migration, schema or contract file changed (same treatment as P8-42h).
- INCONCLUSIVE 2 closed from the built CSS: `.next/static/chunks/14ovfwt3vn2pg.css` holds `.peer-empty\:block:is(:where(.peer):empty~*){display:block}`, after `.hidden`; in `components/TravelBoard.tsx:84-91` the `.peer` wrapper holds only the five conditional sections, so `Nothing here yet.` shows only when all of them render nothing.
- Truthfulness assertions: in the unit suite, green. No real financial data: fixtures `ZQ42I`/fabricated, #9 `OK no figures`; screenshots kept outside the repo.
- Dataless files: 0.

## Amendment A2 — owner decision D4 (2026-12-07, after G4)

Owner: "add program names on phone". Supersedes T42i-U3(d)'s "the program name is drawn once per group" for the
phone layout only (NITS N6 → fixed by A2): below the table breakpoint, line 1 of EVERY row is program name +
balance, and line 2 starts with the member name (member · tier · age · note), as in the approved mockup's Phone
artboard. Desktop is unchanged: the Program column shows the name on the group-first row only, and
`data-group-first="true"` keeps its exact U3(c)/(d) semantics. Test change allowed: U3(d)'s once-per-group count
applies to the desktop program cell; a new assertion pins the phone line-1 program name on every row (including a
non-first member and a filtered group). Re-run after A2: #1, #3, #5–#10, #12, lint, build, and the phone screenshot.

### After A2 — G2 and G4 re-run, PASS 2026-12-07

Orchestrator, bash, verbatim: #1 `exit=0`; #3 `Test Files  139 passed (139)` `Tests  1512 passed (1512)`; #4 `0 477 0` `dom=07`; #5 `Tests  1 passed (1)` `1`; #6 `Tests  3 passed (3)` `3`; #7 `Tests  2 passed (2)` `2`; #8 `done`; #9 the five OK lines; #10 the four OK lines; #11 `exit=0`; #12 the three OK lines; #13 `29` (M18 added); lint `exit=0` `5 problems (0 errors, 5 warnings)`; `npm run build` `exit=0`; `next.config.ts` and `AGENTS.md` clean. Mutation M18 (phone program name on group-first rows only) failed T42i-U3 and was reverted. Phone screenshot at 390x844 viewed: every row's line 1 is program + balance, line 2 starts with the member. The A2 diff is confined to `components/LoyaltyMembershipLine.tsx` and `lib/loyaltyBalancesUi.test.ts`, both inside the reviewed surface; no re-review needed for a layout-only change pinned by a new assertion and a killed mutant.
