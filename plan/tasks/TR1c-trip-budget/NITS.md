# TR1c-trip-budget — nits (open)
From REVIEW-1 (G3, 2026-12-15). None blocks merge.
- N1 T1C-C4 "exactly five keys" is tautological (asserts its own literal); assert the schema's shape keys instead.
- N2 PATCH {budget:null} on an already-null trip bumps updated_at; I3 says "changes nothing" but checks only the budget.
- N3 The form trims the typed budget; the API refuses leading/trailing spaces. Harmless; do not read the UI as proof of B2.
- N4 (IC2, not run) Phone layout with a 13-digit budget unverified; cells are min-w-0 break-words.
