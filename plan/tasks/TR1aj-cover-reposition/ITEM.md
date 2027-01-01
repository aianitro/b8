# TR1aj — Reposition a travel item's cover photo

**Origin:** owner, 2026-12-31: "travel: when background photo uploaded allow to move within it to apply".
Orchestrator asked two questions; owner answered: (D1) **drag to pan**: the cover menu gains
"Reposition"; the /travel/[id] banner enters a move mode, the owner drags the photo, then Save or
Cancel; one focal point (x %, y %) is stored; no zoom. (D2) **the list thumbnail on /travel uses the
same focal point**. Supersedes TR1ag's "no focal point / reposition" non-goal. Outside ROADMAP §5.

**Tier: Full** (BUILD.md A8). The focal point is persisted: a new column (or columns) on
`trip_covers` (migration) and a contract field on the summaries/details and a new/extended route.
Stated to the owner 2026-12-31.

## Required behaviour
1. **Storage:** focal point x and y as whole or decimal percentages 0–100 on `trip_covers`, default
   50/50 (centred, today's look), CHECK 0..100. A re-upload (Replace) resets it to 50/50.
2. **Contract:** summaries and details carry the focal point next to `coverVersion` (null when no
   photo); a write route (spec-writer picks: PATCH on `/api/v1/trips/[id]/cover` is the natural fit)
   validates 0..100, 404 on no item / no photo.
3. **Trip page:** with a photo, the cover menu (⋯) offers "Reposition photo". Move mode: the banner
   shows a hint ("Drag to move the photo"), inline editing and links on the hero are inert, pointer
   drag (mouse and touch, pointer events, `touch-action: none` only inside the banner during move
   mode) pans the image via `object-position`; Save persists, Cancel (and Escape) restores. Drag
   direction feels natural (dragging down reveals the upper part). Pan clamps at the photo edges.
   Targets >= 44 px on phone; keyboard: arrow keys nudge while in move mode (accessibility).
4. **Display:** hero and /travel list thumbnail both use `object-position: x% y%` from the stored
   point. No image reprocessing server-side.
5. **Phone:** works at 390 px, no sideways scroll, page does not scroll while dragging inside the
   banner in move mode.

## Out of scope
Zoom/scale, rotation, cropping the stored bytes, per-surface different points, several photos.
