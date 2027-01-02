// Travel (owner 2027-01-01, tweak lane) — the Route's stop numbers on the Places box of /travel/[id].
//
// ONE LIST. The Route section used to repeat the places as a numbered, read-only list under its map; that list is gone, and
// the Places box (the editable one) carries each line's stop number instead, so a line matches its dot on the map. The map's
// own tooltips still name every stop, including the home or airport bookends and the flights' airports, which are never a
// Places line and so never get a number here.
//
// A line gets a number only when it is a stop of its own: a country or state with a city inside it is not (the city is the
// stop), a typed place has no point, and a place merged into the stop before it (the same point) or into a home bookend
// keeps no number of its own. A line drawn twice keeps its first number.
//
// REPEATED CITY VISITS (TR1ay, SPEC.md R7, owner decisions D4 and D6). A city held more than once is one Places line PER VISIT,
// and each visit is its own stop (the Route orders them by date). Such a city (`repeatedCityLineKeys`) is numbered ONLY under
// `placeVisitKey` (the key plus its start day), one number per stop that visit begins, and `placeLineNumber` reads a line of
// it by that key alone. So Paris, Lyon, Paris reads 1, 2, 3; a visit merged into the stop before it (back-to-back visits with
// nothing between stay one stop, D6) or absorbed by a home bookend shows no number, as any merged line does. A city held once
// keeps the plain key exactly as before, so its numbers and markup are unchanged.
//
// Types only: this file is imported by the client Places box and by the server page, so it pulls in no catalog.

import type { RouteStop } from './routeStops';

/** The key of a Places line: `kind:code` for a catalog place, `city:<parentKind>:<code>:<name>` for a city. */
export function placeLineKey(line: { kind: string; code: string } | { parentKind: string; code: string; name: string }): string {
  return 'parentKind' in line ? `city:${line.parentKind}:${line.code}:${line.name}` : `${line.kind}:${line.code}`;
}

/** TR1ay: the key of one visit of a repeated city: its line key and its start day. */
export function placeVisitKey(lineKey: string, visitedOn: string): string {
  return `${lineKey}@${visitedOn}`;
}

/** TR1ay: the line keys of the cities an item holds more than once (every copy of one city shares its spelling). */
export function repeatedCityLineKeys(cities: readonly { parentKind: string; code: string; name: string }[]): Set<string> {
  const seen = new Set<string>();
  const out = new Set<string>();
  for (const c of cities) {
    const key = placeLineKey(c);
    if (seen.has(key)) out.add(key);
    seen.add(key);
  }
  return out;
}

/**
 * TR1ay: the number a Places line shows. A visit of a repeated city (`repeated`, from `repeatedCityLineKeys`) reads its own
 * visit key only, so a visit that begins no stop of its own shows none; every other line reads its plain key, as before.
 * Undefined when the line is no stop.
 */
export function placeLineNumber(
  numbers: Readonly<Record<string, number>>,
  line: { kind: string; code: string } | { parentKind: string; code: string; name: string; visitedOn?: string | null },
  repeated: ReadonlySet<string> = new Set(),
): number | undefined {
  const key = placeLineKey(line);
  if ('parentKind' in line && repeated.has(key)) {
    return typeof line.visitedOn === 'string' ? numbers[placeVisitKey(key, line.visitedOn)] : undefined;
  }
  return numbers[key];
}

/**
 * Each Places line's stop number, by `placeLineKey` (TR1ay: a city in `repeated` by `placeVisitKey` only, one number per
 * visit that begins a stop). Empty when no Route is drawn (`shown` false). `bookends`: the first and
 * the last stop are the item's start and end (a typed item with a usable start), never a Places line.
 */
export function routePlaceNumbers(stops: readonly RouteStop[], shown: boolean, bookends: boolean, repeated: ReadonlySet<string> = new Set()): Record<string, number> {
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
    if (s.kind === 'city' && repeated.has(key)) {
      if (s.visitedOn !== null && !(placeVisitKey(key, s.visitedOn) in out)) out[placeVisitKey(key, s.visitedOn)] = s.n;
      return;
    }
    if (!(key in out)) out[key] = s.n;
  });
  return out;
}
