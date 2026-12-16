# REVIEW-1 — TR1c-trip-budget
**Verdict:** ACCEPT_WITH_NITS · **Reviewer:** adversarial-reviewer (fresh dispatch, no Write grant;
persisted by the orchestrator from its final answer; log rows condensed)

```yaml
verdict: ACCEPT_WITH_NITS
```

## Falsification log (29 attempts)
1 "0.00" budget falls through a truthiness test — REFUTED (=== null / !== null everywhere).
2 Null budget emitted/rendered as 0.00 or diffed against zero — REFUTED.
3 Float arithmetic in budgetDifference / roll-up — REFUTED (BigInt cents; U1 17-digit + source scan).
4 Roll-up JOIN repeats budget per line — REFUTED (per-trip line subquery; I5 two-line budgeted trip).
5 Start-year rule broken with budgets — REFUTED (U3, I5).
6 Contribution is budget+lines / GREATEST / COALESCE(budget,0) — REFUTED (U2, I5 values).
7 Roll-up shape or Travel semantics changed — REFUTED (I5 toEqual).
8 PATCH absent nulls / null can't clear — REFUTED (JS merge under FOR UPDATE; I3).
9 {} accepted or {budget:null} refused — REFUTED (C2, I3).
10 Request text rules loose — REFUTED (regex; 12 bad values in C1/C2/I2/I3, row byte-identical).
11 Recipient's budgetDifference uses unmasked actual — REFUTED (eligibleCharges(viewer); I6 incl. reveal).
12 Over budget sign / Left-Over swap at zero / red missing — REFUTED (UI2, UI4).
13 B5 texts inexact — REFUTED (UI4 full strip text; footnote verbatim).
14 "Budget" label without a budget — REFUTED (sidebar nav link is chrome, disclosed).
15 Budgeted card leaks Estimate/Difference or drops "No planned items yet." — REFUTED.
16 Form sends "" or Edit doesn't prefill — REFUTED (trim note → N3).
17 Client file imports db — REFUTED.
18 Migration default / NOT NULL / scale / CHECK / down scope — REFUTED.
19 Response not strict / null-together missing — REFUTED.
20 Superseded assertions beyond S1–S8 — REFUTED by reading; exact lines → IC1.
21 #4 counts comment-only ids — REFUTED.
22 T1C-C4 "exactly five keys" proves nothing — CONFIRMED → N1.
23 PATCH {budget:null} on null "changes nothing" — CONFIRMED minor (updated_at) → N2.
24 M1/M18 literal forms equivalent — claim ACCEPTED.
25 Hook-limited mutations leave holes — acceptable.
26 Untouched-file lists violated — REFUTED.
27 13-digit budget forces sideways scroll at 390 px — INCONCLUSIVE → IC2 (low risk; min-w-0 break-words).
28 Real figures in diff — REFUTED.
29 Ledger write or bare-table read added — REFUTED.

## Findings (all NIT)
- **N1** packages/contracts/trips.test.ts:558 — "exactly five keys" asserts the test's own literal; a new optional roll-up key would pass C4 (I5 toEqual covers emitted keys).
- **N2** tripsStore.ts:269 / tripBudget.test.ts:265-267 — {budget:null} on a null budget bumps updated_at; I3 wording "changes nothing" stronger than its check.
- **N3** TripForm.tsx:33-36 — UI trims typed budget (" 5" sent as "5") while the API refuses " 5"; harmless, disclosed.

## Scope violations
None (tripsUi.test.ts adds TripFigures to TRIP_COMPONENTS, required by UI4).

## Inconclusive
- **IC1** removed lines are exactly S1–S7; unbudgeted card markup unchanged.
- **IC2** phone overflow at a 13-digit budget.
