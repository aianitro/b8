# REVIEW-1 — TR1a-trips
**Verdict:** ACCEPT_WITH_NITS · **Reviewer:** adversarial-reviewer (fresh dispatch, no Write grant;
persisted by the orchestrator from its final answer; falsification log rows condensed to one line each)

```yaml
verdict: ACCEPT_WITH_NITS
```

## Falsification log (33 attempts)
1 JOIN multiplication of estimate × charges — REFUTED (per-trip subqueries, tripsStore.ts:142-154).
2 Actual gross of refunds / sign-flipped — REFUTED (plain SUM; difference estimate − actual; I2/I3).
3 Float in money path — REFUTED (NUMERIC in SQL, BigInt cents in JS; U5 16-digit case).
4 Masked charge leaks via chargeCount — REFUTED (one eligibleCharges(viewer) source for list, count, sums).
5 Masked id distinguishable from missing — REFUTED (rowStanding → missing; fixed 404 body; I9 byte-compare).
6 Candidates leak masked/hidden/transfer/untracked/linked — REFUTED (:342-350).
7 Ledger read bypasses visibleTransactions — REFUTED (every SQL string read; #19).
8 Eligibility differs list vs candidates vs PUT — REFUTED today, drift risk (N5).
9 Move leaves two links / race — REFUTED (INSERT … ON CONFLICT DO UPDATE; UNIQUE; I6).
10 Line of another trip accepted on a move — REFUTED (pre-check + composite FK + 23503→400; I6).
11 M12 equivalent-mutant claim false — REFUTED, claim holds.
12 Trip delete cascades into transactions — REFUTED (#18, I13 snapshot).
13 Line delete releases charges — REFUTED (SET NULL (line_id), PG 16.14).
14 Month end / leap / 2100 / zone parse — REFUTED (pure string, U7 scan).
15 Trip ending today is Past — REFUTED (text >=, U2).
16 Two-year trip counted twice / in end year — REFUTED (start year, I5).
17 No budget reads as zero — REFUTED (NULL sum → null budget and gap).
18 Roll-up ignores second landscape / counts excluded or income — REFUTED (:326-329, I5).
19 Read-scope token can write — REFUTED (scopePermits before parsing; I15, M18).
20 Picker by category alone — REFUTED (Travel OR link; UI4, harness d).
21 Picker shows previous row's trip — REFUTED (state keyed by transactionId).
22 Picker writes category — REFUTED (UI4).
23 Empty line shows zero dollars — REFUTED ("—" when count 0).
24 /trips list N+1 — REFUTED (one tripRows query + pgToday).
25 51st line under concurrency — REFUTED (trip row FOR UPDATE).
26 PATCH end-only skips validation — REFUTED (merged triple + DB CHECK 23514→400).
27 Server-only import in client graph — REFUTED (build exit 0).
28 Vacuous acceptance — REFUTED (UI3 positive control; M1–M20 killed).
29 Three out-of-list gift test edits are scope creep — REFUTED (consumer pins required by #9).
30 Picker 200 cap hides current link — CONFIRMED → N1.
31 Any 23503 maps to "planned item not on that trip" — CONFIRMED (race only) → N2.
32 Picker catch-all hides real failures — CONFIRMED → N3.
33 500-charge trip times out — INCONCLUSIVE → IC1.

## Findings (all NIT)
- **N1** tripsStore.ts:407, TripPicker.tsx:52,84 — with >200 trips a row linked to an old Past trip shows "No trip" (linked trip cut from options). Fix: always include the linked trip.
- **N2** tripsStore.ts:440-442 — every 23503 maps to 400 line message; a trip/transaction deleted mid-request should be 404. Fix: branch on constraint name.
- **N3** TripPicker.tsx:45 — 500/network error treated like masked 404; picker vanishes, link invisible. Fix: hide only on 404, else show an error line.
- **N4** giftSurfaceRegistry.ts:163-164 — line write routes claim X1 but X1 probes GET only. Fix: write-route probe or state coverage by shared builder.
- **N5** tripsStore.ts:73-76, 346, 367 — eligibility predicate written three times. Fix: one SQL fragment.
- **N6** TripPicker.tsx:49 — picker offered on hidden/transfer/untracked Travel rows; server always 400. Fix: eligibility in GET, disable select.
- **N7** giftSurfaces.test.ts:197 — fixture dated CURRENT_DATE. Fix: fixed literal.

## Scope violations
None. Gift test edits are consumer pins required by acceptance #9.

## Inconclusive
- **IC1** 500-charge trip render time (orchestrator to run).
- **IC2** optional confirmation of N1 with 201 trips.
