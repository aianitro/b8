# TR1av-place-visit-range — open nits

- N3 (REVIEW-1, accepted): a Route stop without a range carries no `visitedUntil` key (spec expected `null`); harmless, keeps TRF-S14 byte-identical.
- N4 (REVIEW-2, accepted): the inline place-date editor on /travel/[id] stacks start and end at every width (desktop too); side-by-side pushed the × ~19 px past the list edge.
- N5 (REVIEW-2): fixed by the orchestrator in G4 — the field-class restore in tripItemFormMarkup.test.ts is now counted.
- H-TR1av-a (REVIEW-2 Inconclusive): B1 ("+ to" in Safari) verified by reading and a simulated blur only; headless probe is Chrome. Owner to try on the iPhone: tap a date, tap "+ to", end field must appear; pick an end, tap outside, line reads as a range.
- Outside scope: on a very long place name at 390 px the TR1ae "New country" chip wraps one letter per line (same as TR1ae N1).
