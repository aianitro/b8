# P8-42e1c — Nights & miles: a held booking never silently revives a cancellation

**Origin:** P8-42e1 NITS.md N6 and P8-42e1b NITS.md N1 (the same problem in the hotel and flight hold lists). The
owner asked for it on 2026-11-24, after P8-42e1b (`8b2b77d`). Five-agent pipeline.

## The problem

A booking email that cannot be attributed waits in a hold list ("Hotel stays" for hotels, "Flights" for flights).
Tapping "Add to this membership" places it **by hand**, and by hand only the date rule applies. So a held confirmation
can re-book a stay or segments that are cancelled, whether cancelled by a later email or typed as cancelled by the
person. The held item does not show that the code is cancelled. Two known paths:
1. A re-forwarded old confirmation is held (no suffix, unknown forwarder) after the stay was cancelled; one tap
   re-books it (42e1 N6).
2. A booked mail is held; the person then types the legs as cancelled; one tap on the held item re-books them,
   because the typed cancellation keeps the older mail evidence (42e1b N1).

## The request

1. **Never held when it can only revive.** The hotel and flight read passes mark a booked mail `stale` instead of
   holding it when its program and code already have a stay / every segment cancelled, as a mailed booking could
   never apply there (A5). No paid read changes.
2. **Never revives on a tap.** `place` on a held booked item whose code is now cancelled (cancelled after the item
   was held, by mail or by hand) does not re-book: the item resolves (`placed_by_hand`), the cancelled records stay
   cancelled, and the response says so. A person who wants it back re-books by hand (typed write), which already works.
3. **Said on the page.** A held booked item whose code is cancelled shows a fixed line saying the booking was
   cancelled and that "Add to this membership" will not bring it back.
4. 42e1 and 42e1b behaviour is otherwise unchanged; each changed pinned test is named in the spec with an exact-diff
   check. The spec decides whether this needs a contract change (a field on the queue items, a response field) and,
   if so, routes it through contract-guardian.

## Constraints

- Same as P8-42e1 and P8-42e1b: privacy (codes masked), no ledger read, fabricated `ZQ42E` data only, no figures in
  comments, fixtures, tests or commit messages, no new route unless the spec finds one is needed (then registered and
  covered by the surface script).
- Out of scope: the other open nits (42e1 N2, N3, N4; 42e1b N2, N3, N5), 42e2 and later.
