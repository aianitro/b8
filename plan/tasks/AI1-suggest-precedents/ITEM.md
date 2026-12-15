# AI1 — Category suggestions: show the model each row's precedents

**Origin:** owner, 2026-12-14. A rent receipt that arrives every month by Venmo, same account, same
amount, filed by hand as the same rent category every month since early 2026, is suggested as
`Transfer` by the AI. November's `Transfer` proposal was rejected and the row filed by hand; December's
is pending with `Transfer` again. Owner: "How to make AI understand it's for rent without making
explicit rules?" Outside ROADMAP §5.

**Tier: Full, G1 skipped** (BUILD.md A8/A12). No contract, schema, migration or route change is
expected, but the change widens what the suggester sends to a third party (the model prompt) and reads
history that must exclude gift-held rows (P7-41b), so G3 is blocking.

## Diagnosis (orchestrator, read from code and the live ledger, 2026-12-14)
- The bank's description for these rows is the single word "Venmo"; `merchant_name` is null.
- `historySuggestions` (`lib/domain/categorySuggest.ts`) groups past filings by merchant key; "Venmo"
  is split across many categories, so the 80% agreement bar is never met and it stays silent.
- The model (`lib/categorySuggester.ts`, Haiku) sees the unfiled row (with its amount and the bank's
  `TRANSFER_IN`), up to 80 examples sampled from an UNORDERED query as merchant → category with no
  amount, date or account, and a prompt line steering own-account money to a transfer category. The
  signal that identifies the row — the same amount on the same account every month, always filed
  the same way — is never put in front of it.
- Rejected suggestions are discarded; the owner's correction teaches nothing.

## Required behaviour — four parts, the model still decides (no hard-coded rule)
1. **Precedents per row.** For each unfiled row sent to the model, retrieve the most similar earlier
   FILED transactions (similarity over account, amount, description and date pattern; the spec fixes
   the measure, the cap per row, and the look-back) and include them beside that row in the prompt:
   date, amount, description, category, and whether it is the same account (a flag or opaque label,
   never an account id, name or number). The model weighs them; nothing files or suggests by rule.
2. **Corrections.** Recent suggester proposals the owner rejected and then filed differently are given
   to the model as corrections for similar rows ("suggested X for a row like this; the owner filed it
   as Y"). The spec fixes the window and cap.
3. **Prompt bias removed.** Drop the instruction that steers own-account money to a transfer
   category. Replace with neutral guidance: the bank's category is often wrong for person-to-person
   apps (Venmo, Zelle, Cash App, PayPal), and a repeating amount on the same account usually says what
   a payment is for. A real transfer between the owner's own accounts must still come out as a
   transfer category.
4. **Eval.** A suggester eval on FABRICATED data, run against the live model with majority-of-three
   (as `evals/` does for chat), reporting before (current prompt) and after. Cases at minimum: a
   monthly same-amount Venmo rent receipt with precedents → the rent category; a genuine transfer
   between own accounts → transfer; a one-off Venmo of a different amount from the same app → NOT the
   rent category; an ambiguous row with no precedents → null allowed. The spec decides where it lives
   (`evals/` or a script under `apps/web/scripts/`) and how it is run; it is run by hand, not in CI.

## Constraints the spec must make testable
- **Gift rows:** no gift-masked row, in either direction, appears as a precedent, a correction, or an
  example (all reads through `visibleTransactions(null)` and `NOT gift_masked`, as today).
- Hidden rows and untracked accounts behave as today for the unfiled set; the spec states whether
  hidden filed rows may be precedents.
- Prompt size stays bounded (spec fixes caps); the existing `inputTokens` log line keeps working.
- Proposals, TTL, the history path's rationale text, and the confirm path are unchanged unless the
  spec says why. A failure still never fails a sync.
- Pure logic (similarity, selection, prompt building) lives in `lib/domain/categorySuggest.ts` with
  unit tests on fabricated data; the DB reads stay in `lib/categorySuggester.ts`.
- No money figures in tracked files (AGENTS.md); fabricated merchants and amounts in tests and the eval.
