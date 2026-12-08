# REVIEW-1 — P8-42i-travel-balances-table
**Verdict:** ACCEPT_WITH_NITS
**Reviewer:** adversarial-reviewer (read-only; run interrupted once by a network error and resumed with its context)

## Falsification log (16 hypotheses)
| # | Hypothesis | Result |
|---|---|---|
| 1 | Client re-derives a server rule (dot / expiry window / ten-day delay) — `lib/loyaltyBalancesView.ts:83-103` reads `screenshotDue`, `findings[].membershipId`, `overdue` only; age is display-only; test with `today: '2029-01-01'` leaves marks unchanged | REFUTED |
| 2 | Overdue transfer tags both sides / unplaced side tags or crashes — view:91 skips null side and null membershipId; test asserts one tag | REFUTED |
| 3 | Finding lands on the program's first or every membership — keyed by membershipId; fixture puts F before E (after M5 first survived) | REFUTED |
| 4 | Needs attention counts marks, counts after filter, hides 0 — `chipCounts` counts rows over all rows before filtering; All and Needs attention always drawn | REFUTED |
| 5 | Hydration mismatch — `useSyncExternalStore(noop, localIsoDate, () => null)`: server and hydrating client both render the as-of date, then the device day | REFUTED (nit N2) |
| 6 | searchParams array/empty/case/unknown, tab links keeping a stale filter | REFUTED |
| 7 | Trips `Nothing here yet.` via `peer-empty` shows while sections exist | REFUTED by reading; browser unverified (INCONCLUSIVE 2) |
| 8 | 42a2 member-number rules broken by the move to `LoyaltyMembershipDetails.tsx` | REFUTED |
| 9 | null shown as 0 / zero as —; null-branch pin defeated | REFUTED |
| 10 | gifts-surface-check edits weaken gift safety (H12 word ban, H21) | REFUTED (nit N1) |
| 11 | Pin moves loosened a still-applicable assertion | REFUTED by reading; INCONCLUSIVE 1 for removed lines |
| 12 | Expansion content missing / visible while collapsed / static aria-expanded | REFUTED |
| 13 | Second or missing `Update from screenshot` per row | REFUTED |
| 14 | Phone horizontal scroll or tab label overflow at 390 | INCONCLUSIVE 3 (nit N3) |
| 15 | Elite lingers / `loadElite` still called | REFUTED |
| 16 | Next route types reject the optional `searchParams` default | INCONCLUSIVE 4 |

## Nits
- **N1** `scripts/gifts-surface-check.mjs:1621-1625` — H21's dollar check now reads markup with `<script>` removed (an RSC chunk reference collided with the amount). Rendered text still covered. Undeclared in the spec → record as amendment.
- **N2** `lib/domain/loyaltyBalances.ts:66-69`, `components/TravelBalancesTable.tsx:29,48` — before hydration the Updated cell shows the ISO as-of date, not age words; a tab left open past midnight keeps the old day until reload. Display only.
- **N3** `components/TravelTabs.tsx:15-18` — "Certificates" is tight in its cell at 390 px.
- **N4** `components/LoyaltyAddPanel.tsx:60-74` — `role="menu"`/`menuitem` without the menu keyboard contract (arrows, Escape, outside click); a disclosure pattern would match the behaviour.
- **N5** `components/LoyaltyListEditor.tsx` — stale comment names the deleted `LoyaltyProgramCard`.
- **N6** Phone line 1 of a non-first group member shows the member, not the program (follows frozen U3(d); owner's design question).

## Scope violations
None.

## Inconclusive — requires execution
1. Removed `expect(` lines inside the pin ranges must concern only removed sections or be re-asserted.
2. `Nothing here yet.` hidden when a Trips section exists, shown when none.
3. Tab label fit at 390 px.
4. `next build` (or typegen + tsc) accepts the page's optional `searchParams`.
