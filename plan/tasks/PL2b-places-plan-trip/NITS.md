# PL2b-places-plan-trip — open nits (from REVIEW-1.md)

- N2 Unlinking an orphan plan answers 200 `{plan}` with a non-catalog code that fails `PlanCreateResponseSchema` (spec Q5 contradicts itself). Needs a spec decision.
- N3 Link route: absent plan + malformed body answers 400, not 404 (matches PL2 PUT order; spec wording).
- N4 Two periodEnd implementations (domain `periodEndOf` on the trip page, contract `tripPeriodBounds` in the store); add a parity test.
- N5 Trip page Places section depends on PL1 `loadPlaces` for member dots; its failure hides plans that loaded.
- N6 A raw-SQL trips row the DB CHECK accepts but the contract refuses (e.g. day `2031-02-30`) makes /trips/<id> 500 (ended computed outside the try) and empties the /places trip picker. Reachable only by raw SQL.
