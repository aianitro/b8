// Travel (owner 2027-01-01, tweak lane) — the Route's stop numbers on the Places box of /travel/[id].
//
// ONE LIST. The Route section used to repeat the places as a numbered, read-only list under its map; that list is gone, and
// the Places box (the editable one) carries each line's stop number instead, so a line matches its dot on the map. The map's
// own tooltips still name every stop, including the home or airport bookends and the flights' airports, which are never a
// Places line and so never get a number here.
//
// A line gets a number only when it is a stop of its own: a country or state with a city inside it is not (the city is the
// stop), a typed place has no point, and a place merged into the stop before it (the same point) or into a home bookend
// keeps no number of its own. A line drawn twice (impossible today, each place is listed once) keeps its first number.
//
// Types only: this file is imported by the client Places box and by the server page, so it pulls in no catalog.

import type { RouteStop } from './routeStops';

/** The key of a Places line: `kind:code` for a catalog place, `city:<parentKind>:<code>:<name>` for a city. */
export function placeLineKey(line: { kind: string; code: string } | { parentKind: string; code: string; name: string }): string {
  return 'parentKind' in line ? `city:${line.parentKind}:${line.code}:${line.name}` : `${line.kind}:${line.code}`;
}

/**
 * Each Places line's stop number, by `placeLineKey`. Empty when no Route is drawn (`shown` false). `bookends`: the first and
 * the last stop are the item's start and end (a typed item with a usable start), never a Places line.
 */
export function routePlaceNumbers(stops: readonly RouteStop[], shown: boolean, bookends: boolean): Record<string, number> {
  const out: Record<string, number> = {};
  if (!shown) return out;
  // A start the route could not draw adds no bookends, so the flag alone is not trusted: the two ends share the start's point.
  const last = stops[stops.length - 1];
  const wrapped = bookends && stops.length >= 2 && stops[0].lat === last.lat && stops[0].lon === last.lon;
  stops.forEach((s, i) => {
    if (wrapped && (i === 0 || i === stops.length - 1)) return;
    if (s.kind === 'airport') return;
    const key = s.kind === 'city'
      ? placeLineKey({ parentKind: s.parentKind ?? '', code: s.code, name: s.short })
      : placeLineKey({ kind: s.kind, code: s.code });
    if (!(key in out)) out[key] = s.n;
  });
  return out;
}
