# TR1a-trips — nits (open)
From REVIEW-1 (G3, 2026-12-15) and G2 screenshots. None blocks merge.
- N1 Picker's 200-trip cap can hide the row's current link (needs >200 trips). Include the linked trip always.
- N2 Every FK 23503 on link PUT answers 400 "planned item not on that trip"; a mid-request trip/transaction delete should be 404.
- N3 TripPicker swallows 500/network errors like a masked 404; show an error line instead.
- N4 Registry says line write routes are X1-covered; X1 probes GETs only.
- N5 Eligibility predicate duplicated three times in tripsStore.ts; extract one fragment.
- N6 Picker shown on hidden/transfer/untracked Travel rows where every choice is refused.
- N7 giftSurfaces.test.ts fixture dated CURRENT_DATE.
- N8 (orchestrator, G2 screenshot) Phone: trip page Item column narrow; long labels wrap to many lines at 390 px.
- N9 (implementer) Re-filing a row to Travel inside an open sheet shows the Trip picker only on the next open.
