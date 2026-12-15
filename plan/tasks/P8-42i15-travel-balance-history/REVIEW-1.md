# REVIEW-1 — P8-42i15-travel-balance-history
**Verdict:** ACCEPT_WITH_NITS (escalate to BLOCK if INC-1 confirms)
**Reviewer:** adversarial-reviewer (fresh dispatch; no Write grant, persisted by the orchestrator)

## Falsification log (28 attempts; summary of the reviewer's table)
REFUTED: 1 last element = current reading (same rows, same comparator, total order); 2 I1 non-vacuous;
3 cap/truncated; 4 exact BigInt change, sign current minus previous; 5 no cross-unit change; 7 no
leak of id/recorded time/number/name; 8 auth (401, read token 200, peer same body); 9 unknown id 404;
10 no join multiplication; 11 GET read-only; 12 fetch only on open; 13 no stale/cross-membership
flash; 14 errors visible; 15 empty/zero handling; 16 UTC axis; 22 pins minimal, T42a-U4 untouched;
23 no money figures; 24 client/server boundary; 25 deterministic tests; 26 canonical balances parse;
27 non-goals respected; 28 mutation gate (M6 killed by U5 only).
CONFIRMED (nit): 6 oldest row of a truncated window shows "—" (N3); 21 harness #13(a) page half is
vacuous because body is overflow-hidden and the page scrolls in `div.flex-1` (N1).
INCONCLUSIVE: 17 same-date tooltip (INC-3); 18 desktop 1470 Expires/Program width after the extra
track (INC-2); 19–20 phone row with certificate + seven-digit balance, line two clipping (INC-1).

## Findings
- **N1** scratch harness assertion (a) page half cannot fail; assert on the scroller and each row.
- **N2** `apps/web/lib/loyaltyBalancesUi.test.ts:361-364` comment cites a measurement made for the
  10-track grid.
- **N3** `lib/domain/loyaltyHistory.ts:159` truncated window's oldest row shows "—" (allowed by D7).
- **N4** `components/charts/LoyaltyHistoryChart.tsx:56` same-date points may share one tooltip.
- **N5** `components/LoyaltyMembershipLine.tsx:98-108` every row lost 44 px; pending INC-1/INC-2.
  BLOCK if INC-1 shows overflow or a clipped delete icon.

## Scope violations
None.

## Inconclusive — requires execution
- **INC-1 (phone 390, BLOCK if fails and passes on HEAD).** Seed a points membership with a
  seven-digit balance, member number of 8+ chars, no tier, as-of CURRENT_DATE-400, one unused
  certificate; and a twin without the certificate. Per row assert: row scrollWidth <= clientWidth;
  delete cell right <= innerWidth-16; line two scrollWidth <= clientWidth; page scroller
  `body > div.flex-1` scrollWidth <= clientWidth. Compare with HEAD.
- **INC-2 (desktop 1470 with sidebar).** Longest inactivity finding and an "Atmos Rewards"-length
  program name: no truncation of `[data-attention="expiry"]` or the program span, single-line rows;
  compare with HEAD.
- **INC-3 (same-date tooltip).** Hover each of the two 2001-04-15 dots; do the tooltips differ?
