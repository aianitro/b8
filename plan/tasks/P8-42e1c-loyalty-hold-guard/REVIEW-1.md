# REVIEW-1 — P8-42e1c-loyalty-hold-guard
**Verdict:** ACCEPT_WITH_NITS
**Reviewer:** adversarial-reviewer (2026-12-01, read-only; HEAD compared via spec findings, EVIDENCE.md, commands 8 and 10)

## Falsification log (summary)
| # | Hypothesis | Result |
|---|---|---|
| 1 | Hotel revive-only check precedes no-code/no-dates, so undated mail becomes `stale` | REFUTED (`loyaltyBookingRead.ts:354-375`; `cleanDates` both-or-neither; I1 `ctl-undated`) |
| 2 | Hotel check runs after attribution / not-mine list (42e1 N6 shape) | REFUTED (:375 before `placeBooking` and not-mine query; I1 counts; M1) |
| 3 | Hotel rule widens to cancellations, booked stays, other programs | REFUTED (kind guard; program-scoped SQL :316; I1 controls; M2, M3) |
| 4 | Flight rule disagrees with real `planFlight` | REFUTED (`reviveOnly` :334-339 vs domain :273-285; I2 controls; M5, M6) |
| 5 | Wholly cancelled flight case changed | REFUTED (standing check first, unchanged; I2(a)) |
| 6 | Flight not-mine revive-only becomes `not_mine_known` | REFUTED (I2(c)) |
| 7 | `flight_cancelled` caught by the rule | REFUTED |
| 8 | Removing the hotel lift changes a date rule or a cancellation | REFUTED (domain `supersedes` :244-250; I3 controls incl. same-day) |
| 9 | Cancelled stay touched on place | REFUTED (whole-row `s::text`; M4) |
| 10 | Partly cancelled flight place drops the plan or re-books | REFUTED (I4(a)(b), complete control; M7) |
| 11 | Held flight cancellation stops cancelling | REFUTED |
| 12 | Hotel D4 SQL repeats items or yields null | REFUTED (scalar `coalesce(… EXISTS …, false)`; I5; M10) |
| 13 | Flight D4 counts unlisted legs or ignores program | REFUTED (leg triple match `loyaltyFlightStore.ts:256-262`; I5 flip; M8) |
| 14 | `codeCancelled` true for cancellations or stored | REFUTED (M9) |
| 15 | Contract not strict | REFUTED (U1; orchestrator M12) |
| 16 | Sentence on truthy non-boolean / wrong section / quotes a button | REFUTED (`=== true`; U2; command 7; M11) |
| 17 | Carried tests over-edited | REFUTED (command 8) |
| 18 | Non-goal files edited | REFUTED (commands 9, 10) |
| 19 | Identifier in new log or UI text | REFUTED |
| 20 | Race between `stayCancelled` and a typed write | REFUTED (both lock membership rows `FOR UPDATE`) |
| 21 | Tests vacuous | REFUTED (M1–M11 recorded) |
| 22 | Test evades the `$digit` scan | REFUTED by spec note |
| 23 | Attributed revive-only hotel mail stored row changes vs HEAD | CONFIRMED → nit N1 |
| 24 | Command 4's `1 436` hides a regression | INCONCLUSIVE → orchestrator ran it on clean HEAD at G3: same failure, pre-existing |

## Findings
Nits N1–N4, recorded in NITS.md. No BLOCK. No scope violation.
