# TR1ag — open nits (G3 REVIEW-1, ACCEPT_WITH_NITS, 2026-12-31)
- N1 Sequence restarts after migrate:down/up or a table restore without it; a year-long `immutable` cache at `?v=1` could show an old photo. Rollback path only. Fix: note in rollback, or setval above the old max.
- N2 TripItemHeader `written` hold: another tab's replace/remove keeps this tab on a stale URL until remount (broken img if removed); a late PATCH reply can flicker the hero off until its refresh. Self-heals.
- N3 No `onError` fallback on the hero and list `<img>`; a failed GET draws the broken-image box.
- N4 PUT buffers the whole body (up to the proxy cap) before the 4 MiB check; an early Content-Length reject would be cheaper.
