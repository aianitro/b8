# UX3 — category picker in the transaction detail sheet — gate log

Owner request 2026-12-14: from the dashboard's Uncategorized list, the detail sheet showed the
category but could not set it; only the row's pencil dialog could.

## Tier — tweak lane (BUILD.md A12)
A8 four-part test: no contract surface, no migration, no outbound surface, no money arithmetic.
UI-only, about 120 changed lines across five components, no route, loader or store change
(the sheet uses the existing `setCategory` PATCH; callers pass categories they already load).

## Change
`TransactionDetailSheet` takes optional `categories` / `suggested`; when given, the Category
section's Budget line is a grouped picker (same groups and ✨ suggestion as the pencil dialog).
Saves on change, refreshes the list on close (the `dirty` path the note and date use), so the
row does not leave the Uncategorized card while its sheet is open. Passed from
UncategorizedCard, WatchlistCard, TransactionTable and AccountStatementList; ReceiptCaptureCard
stays read-only. Merchant rule, transfer pairing and wallet funding stay in the pencil dialog.

## Checks — PASS 2026-12-14 (orchestrator)
tsc `exit=0` · eslint on the five files `exit=0` · `Test Files 142 passed (142)`,
`Tests 1523 passed (1523)` · `next build` `exit=0`.
Live probe on a scratch DB (fabricated rows), dashboard → Uncategorized → row name → sheet:
390 and 1440 both: picker present, pick saved (`mapped_category` read back with psql), sheet
still open after save, no error; close (✕) refreshes and the filed row leaves the list. Select
computed font-size 16px at 390 (no iOS focus zoom), 14px at 1440. One shrunk screenshot viewed.
Escape did not close the sheet under the headless CDP key event, untouched sheet included;
the change does not touch the Esc handler. Not investigated; owner to try on a real device.

## Review — /code-review low
One finding, fixed: a saved category missing from the passed list (renamed or removed) would
have shown as "Uncategorized". The saved name is now rendered as its own option. Re-ran tsc,
lint, suite, build: all green.

## Cost (A12f)
Session total, including the unrelated token audit earlier in it: ~54 model calls, avg context
~100K, peak ~141K; no subagent but the review.
