# TR1at gates

**Tier: Full** (A8), 2027-01-01. New table(s) + migration, contract additions, new routes (flights on
a travel item, link to loyalty_segments). Stated to the owner in the first reply. Owner answers
D1-D4 in ITEM.md (all four recommended options).

| Gate | Result | Notes |
|---|---|---|
| G0 | ✅ 2027-01-01 | Spec by spec-writer, persisted verbatim. Decisions DQ1–DQ17 taken in spec (leg on one item ever; typed window ±3 days, any day on undated; period edits never touch flights; flight before place on the same day; no airport/city snapping; linked legs read live, cancelled hidden). |
| G1 | ✅ 2027-01-01 | contract-guardian (CONTRACT.md). Orchestrator ran tsc (0), migrate up/down/up on `b8_tr1at_throwaway` (PG 16), spot inserts: typed identity unique, airports differ, carrier/number pair, airport shape all refuse. Lease closed; hashes in G1.sha256. Ruling A0 below. |

## A0 (orchestrator, 2027-01-01) — G1 rulings
- The guardian added three schema messages the spec did not name: `TRIP_FLIGHT_CARRIER_MESSAGE`, `TRIP_FLIGHT_NUMBER_MESSAGE`, `TRIP_FLIGHT_EMPTY_PATCH_MESSAGE` (bad carrier shape, bad number shape, empty PATCH). Accepted as fixed schema messages outside `TRIP_FLIGHT_REFUSALS`; TRF-C13 asserts the ten refusals exactly AND that these three are fixed and echo no input.
- `packages/contracts/tripFlights.test.ts` (TRF-C1…C14) is written by the implementer (guardian role writes no tests).
- No `kind` column: typed ⇔ `segment_id IS NULL` (`trip_flights_kind_shape`). DQ7 identity is a partial unique expression index with COALESCE (PG 14+). Cap and window are store rules: count + insert under `SELECT … FOR UPDATE` on the item's `trips` row.

| G2 | ✅ 2027-01-01 | Implementer: #1–#22 pass (#19 reviewed: 13 deleted lines in routeStops.ts/TripRouteMap.tsx, each replaced by S4/D3; #11 55 fails = T8 baseline set exactly; probe `PROBE OK 100 checks`). Orchestrator re-ran tsc (0), the 7 new/wiring test files (87 pass), read both shrunk screenshots (dashed flight arcs + planes, legend 1–6 as PF-2). Budgets met with thin margins (Europe +1973/2000 per flight; PF-11 136604/140000). Deviations accepted: PATCH checks window only when `date` is in the body; unknown leg → the one 404, cancelled leg / linked PATCH → generic trips 400; own body check `flightResponses.ts` for exact sentences; TRF-M7 whole-frame uses HNL→CDG→SYD; TRF-M1 snapshot via sha of model minus `box`; #16 as written is vacuous for route dir (grep without -r), re-run with -r clean. Cosmetic nit: OurAirports municipality for CDG is long ("Paris (Roissy-en-France, Val-d'Oise)"). |
| G3 | ACCEPT_WITH_NITS 2027-01-01 | adversarial-reviewer REVIEW-1: 28 hypotheses, 26 refuted, 1 inconclusive (#7, run by orchestrator = 0), 1 confirmed nit N1 (unknown key echoed). |
| G4 | ✅ 2027-01-01, committed `03adb59`, pushed on the owner's go-ahead | A1: N1 fixed in `flightResponses.ts` (custom issues only), TRF-I8 expectation re-pinned. Orchestrator: tsc 0, eslint 0, #7 = 0, #16 with -r clean, integration tripFlights 24/24, no `$<digits>` money figure in task files. Full unit suite runs in the pre-commit hook. |
