# UX2 — Transactions: show the giver that a row is held as a gift

**Origin:** owner, 2026-12-11, after marking a Best Buy purchase as a gift and attaching it (gift 10): "on Transactions
page in the table have a mark that it's a masked gift (even proper category is assigned)". Outside ROADMAP §5; touches
the gift read path (P7-41a–c), the app's most privacy-sensitive surface, so the full five-agent pipeline runs
(spec-writer → G0 → [G1 if a contract changes] → implementer → G2 → adversarial review → G4).

## Required behaviour
1. On `/transactions` (the table, desktop and phone layouts), a row that is held by a gift **whose giver is the signed-in
   viewer** shows a small gift mark (lucide `Gift`, muted) next to its merchant/name. Its accessible name and tooltip:
   `Hidden from <recipient display name> until <reveal date>` (reveal date as `YYYY-MM-DD` or the page's date style).
   It shows whatever category the row has.
2. **For every other viewer — above all the gift's recipient — nothing changes**: the masked row renders exactly as it
   does today, byte-for-byte in the parts a gift affects, with no mark, no tooltip, no `data-` attribute, no extra JSON in
   the RSC payload, and no extra request. A viewer who is neither giver nor recipient (if one can exist) also sees no mark.
3. After the reveal date the gift is no longer held: no mark for anyone.
4. Other pages (dashboard, account pages, category pages, digest email, chat tool) are unchanged by this task; the spec
   lists them and states whether any of them should also mark (default: no — out of scope).

## Constraints the spec must make testable
- The flag is computed on the server, through the existing gift read path, for the viewer only; the giver-side data
  never reaches the recipient's render or payload. The gift surface registry and `scripts/gifts-surface-check.mjs`
  must prove it over real HTTP for both users (an H-check: giver sees the mark; recipient's `/transactions` HTML and
  RSC payload contain neither the mark, the recipient's own name in a tooltip, the reveal date, nor any new attribute).
- No money figures in tracked files; fabricated data in tests.
- Separately noted (not this task): the owner reported "best buy" (lower case) found nothing when attaching; the server
  log shows that gift's candidate list returned 1 row; the matcher is case-insensitive (`lib/domain/giftMatch.ts:144-149`,
  test T41b-M5). Awaiting the owner's description before any change.
