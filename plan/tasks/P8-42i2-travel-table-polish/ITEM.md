# P8-42i2 — Nights & miles: balances table polish

**Origin:** owner, 2026-12-09, after looking at the live /travel (b587837) at a laptop window (~1470 px wide, sidebar
open): "fix them now. also remove source of data (screenshots/manual)". Follow-up to P8-42i; same surface.

## Owner decisions
- **D1** The Updated cell shows the age only (`today`, `yesterday`, `N days ago`, `N months ago`, `N years ago`, or `—`).
  The source word (`typed`, `imported`, `email`, `screenshot`) is removed from the row, desktop and phone.
  Supersedes P8-42i SPEC "Relative age" last sentence (`<age words> · <source word>`).
- **D2** At desktop widths the Updated text never wraps, and the Balance text never wraps or touches the next column
  (a visible gap of at least the table's column gap between the balance's last character and the Updated text).

## Acceptance (orchestrator runs these; bash, repo root)
1. `(cd apps/web && npx tsc --noEmit --incremental false; echo "exit=$?")` → `exit=0`
2. lint → `exit=0`, 0 errors, ≤5 warnings
3. `npm test` → `Test Files  139 passed (139)`, `Tests  1512 passed (1512)` (counts unchanged: assertions edited, none added or removed as tests)
4. Integration: `apps/web/app/api/v1/loyalty/loyaltyBalances.test.ts` → `Tests  2 passed (2)`; the whole integration suite `0 477 0`.
5. `grep -nE "SOURCE_WORD|· \\$\\{|source\\]" apps/web/lib/domain/loyaltyBalances.ts apps/web/components/LoyaltyMembershipLine.tsx apps/web/components/TravelBalancesTable.tsx` → no line renders a source word into the row.
6. `grep -rnE "· (typed|email|screenshot|imported)'" apps/web/lib apps/web/app/api/v1/loyalty --include='*.test.ts'` → nothing (every pin now expects the bare age), and the tests assert the NEGATIVE: a row whose reading has each of the four sources contains none of the four words in its row cells (desktop and phone line 2).
7. `npm run build` → `exit=0`.
8. Browser evidence on the scratch DB (`screenshots.mjs` copy) at 1470x900 and 1280x800 desktop and 390x844 phone: for every row, the Updated element is one line (`el.getClientRects().length === 1` on its text node range, or `scrollHeight <= lineHeight*1.5`) and the balance element's right edge is at least 8 px left of the Updated element's left edge; values pasted into `EVIDENCE.md`. Include a long balance (e.g. a seven-digit points figure written as digits with group separators in the fixture — fabricated, not money) and `13 months ago`.
9. Scope: only `apps/web/lib/domain/loyaltyBalances.ts`, `apps/web/components/LoyaltyMembershipLine.tsx`, `apps/web/components/TravelBalancesTable.tsx`, the three T42i test files, and `plan/`. `git status --short` reviewed.

## Constraints
- `SOURCE_WORD` may be deleted if nothing else uses it; the stored `source` field, the contract and every route stay as they are.
- `m.balance === null ? <span …>—</span>` shape stays (lib/loyalty.test.ts:517).
- No new figures in tracked files beyond fabricated fixture point counts (no `$`, no cents).
