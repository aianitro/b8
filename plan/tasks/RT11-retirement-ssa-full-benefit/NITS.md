# RT11 nits (from REVIEW-1)

- N1 FIXED (A2): set `A4_GROWTH` (growth 500, inflation 300, S = 12) + RT11-P15; deposit-after-growth and claim-month-inflation mutations each `2 failed`.
- N2 Acceptance #7's `^-\s*expect` detector misses loop-form assertions. The orchestrator ran the broader awk check instead: clean.
- N3 The client chart now imports `ssaMonthlyCents` as a value, which pulls the projection module (and zod via giftMatch) into the client bundle. This adds bundle weight but does not break the server/client boundary.
- N4 FIXED (A2): monthly part and track label drawn only when non-null; RT11-U14.
- N5 Stale test titles (RT10-U5, RT10-P4, RT10-U1) contradict their rewritten bodies. They are frozen by acceptance #7.
- N6 RT11-U1's surplus branch checks only the direction of `value`, not the per-point balances/ssa diffs. Those are covered elsewhere.
- N7 An unknown (overflow) drawdown with a benefit no longer shows `ssa` on today's point (RT9 showed 12 × b). This follows the spec's null rule, and the owner has been told.
