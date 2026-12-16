# REVIEW-1 — TR1b-trips-suggest
**Verdict:** ACCEPT_WITH_NITS · **Reviewer:** adversarial-reviewer (fresh dispatch, no Write grant;
persisted by the orchestrator from its final answer; log rows condensed)

```yaml
verdict: ACCEPT_WITH_NITS
```

## Falsification log (27 attempts)
1 "From" end is 365 days — REFUTED (monthsBefore on month index, keeps day; 2028-03-01 → 2027-03-01).
2 Feb 29 start emits invalid day / rolls to March — REFUTED (min with tripDaysInMonth; U5 sweep).
3 +7 days wrong across month/year/leap/2100 — REFUTED (nextDay carry; U5 vs in-test successor, 36890 days).
4 Ends exclusive — REFUTED (BETWEEN; I2/I3 edges).
5 Window from unit text / today / tab — REFUTED (periodStartOf/periodEndOf only; U4).
6 JOIN repeats rows — REFUTED (EXISTS; accounts 1:1).
7 total disagrees with list or counts masked row — REFUTED (one masked CTE, COUNT OVER partition).
8 Cap before dismissed split — REFUTED in code (PARTITION BY dismissed), untested → N1.
9 Non-deterministic ties — REFUTED (date DESC, id DESC; I4).
10 Masked vs unknown 404 differ / 400 before 404 — REFUTED (dismissalStanding; I10/I11 byte compare).
11 Giver's dismissal leaks pre-reveal — REFUTED (I10).
12 Recipient can DELETE masked dismissal — REFUTED (404; I10, H27 probe 4).
13 PUT not idempotent under concurrency — REFUTED (ON CONFLICT DO NOTHING; I5 five concurrent).
14 Cascades missing/too broad — REFUTED (both FKs CASCADE inward only; I8).
15 Dormant dismissal listed or lost — REFUTED (I6, I11).
16 Candidates changed / count on /trips — REFUTED (#20, I5, I14, UI5).
17 Read token writes / params before auth — REFUTED (callerOf first; I13).
18 Page and route disagree — REFUTED (same store fn; H27 probe 3).
19 Client pulls lib/db — REFUTED.
20 Money math or sign flip in UI — REFUTED (UI2).
21 X1 suggestions probe vacuous — REFUTED (giverSees positive control).
22 C1 suggestions probe vacuous — CONFIRMED → N2.
23 H27 clock/state dependent — REFUTED (2000–2100 trip, DB recreated).
24 Unmutated contract halves hide a gap — REFUTED (C1/C4 assert literally).
25 Contract lacks total >= suggestions.length — CONFIRMED → N3.
26 Fixture leaks a real figure — REFUTED (#23).
27 T41c-C1 timeout caused by this change — INCONCLUSIVE → IC1.

## Findings (all NIT)
- **N1** tripSuggest.test.ts:285-341 — no case with >25 rows plus dismissals; a "cap before split" mutant survives; dismissed cap never exercised. Code correct (tripsStore.ts:393-394).
- **N2** giftAttach.test.ts:228-246 — C1 suggestions probe's row is GIFT_CATEGORY and on a trip, so never suggested; no positive control (same shape as TR1a's C1 candidates probe). Masking proven by I10, X1, H27.
- **N3** packages/contracts/trips.ts:421-427 — schema accepts total 0 with 25 suggestions; S5 invariant not refined.
- **N4** TripSuggestions.tsx:104 — "Dismissed (25)" when more than 25 dismissed (per spec; owner note).
- **N5** app/trips/[id]/page.tsx:10 — header comment cites H26 only.

## Scope violations
None.

## Inconclusive
- **IC1** T41c-C1 duration ×3 (orchestrator).
- **IC2** optional: confirm N1 mutant survives.
