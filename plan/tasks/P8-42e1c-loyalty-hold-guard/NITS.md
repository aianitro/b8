# NITS — P8-42e1c-loyalty-hold-guard

From REVIEW-1 (G3 ACCEPT_WITH_NITS, 2026-12-01). None fixed in this task.

- **N1** `apps/web/lib/loyaltyBookingRead.ts:375` (and :424) — a forwarder-attributed `hotel_booked` mail over a
  cancelled stay is now stored `stale` with `membership_id` NULL; at HEAD it reached `applyBooking` and kept the
  attributed membership. Forced by D7's order and consistent with the flight pass (membership stored only for
  `recorded`), but D1 does not name it and no test pins either behaviour. Follow-up: state it as a residual or pin it.
- **N2** `apps/web/lib/domain/loyaltyBooking.ts:239-242`, `apps/web/lib/domain/loyaltyFlight.ts:199-206` — domain doc
  comments still say the hold's `place` may re-book a cancelled stay / bring a cancelled flight back. No longer true.
  Domain was frozen by non-goal; fix together with the unused `byHand` residual.
- **N3** `apps/web/lib/loyaltyBookingRead.ts:260-262` vs `:672` — comment says no caller passes `byHand` any more, but
  `resolveBooking` passes a literal `false` (default `byHand = false` at :267). Harmless; align with N2's cleanup.
- **N4** `apps/web/app/api/v1/loyalty/loyaltyHoldGuard.test.ts:276-293` — I1 (and I2) never use a forwarder-matched
  mail, so the attributed path in N1 is untested. Not required by the spec's scenarios.

Outside this task (found at G2, A1): `apps/web/app/api/v1/budget/yearEndMoves.test.ts` fails on the 1st of any month —
its move assertions are guarded by `getDate() !== 1` but its streak assertion (line 48) is not. Reproduced on clean
HEAD `8b2b77d` on 2026-12-01.
