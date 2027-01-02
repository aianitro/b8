// Travel (TR1as, plan/tasks/TR1as-trip-route-map/SPEC.md D5, D6; owner decisions D3, D4) — the "Route" section of
// /travel/[id]: the item's stops in visit order on the bundled outline map, cropped to fit them, numbered dots joined by
// curved arcs with a direction mark, and an ordered legend under it.
//
// A SERVER COMPONENT THAT DRAWS A FINISHED MODEL. The page derives the stops (`routeStops`) and the geometry (`routeMap`,
// server-only, the one new reader of the outlines) and hands both in; this file imports no outline and computes no
// coordinate, so the map's path text is in the HTML and none of the geometry is in a client bundle. No hook, no request,
// no clock: an inline edit's existing `router.refresh()` re-renders the page, and the Route follows.
//
// NOTHING WITH FEWER THAN TWO STOPS (D4, S6). No heading, no empty box, no "no route" sentence: the section is absent.
//
// THE LEGEND IS THE ACCESSIBLE TEXT. The svg is one image named "Route: 1 Zqlyon, 2 Germany, …" (bare names, so commas only
// separate stops); its dots and numbers are hidden from assistive technology, and the ordered list under it says each stop
// with its flag or tree, its name and its own visit date (the list's own numbering is what a screen reader announces, so
// the drawn number beside each row is hidden too). Names wrap (`min-w-0 break-words`), so a long town name never
// widens a phone's page.
//
// ONE NEUTRAL COLOUR. The route is slate-700 over the map's neutral land fill: no member colours, no visited shading. The
// section's own text follows the trip page's grays.
//
// FLIGHTS (TR1at, plan/tasks/TR1at-trip-flights/SPEC.md D5, D7, S7 as amended). A flight arc is the same path with
// `data-route-flight` and the model's dash; its mark is a plane (`data-route-plane`, with `data-heading`) in its own group
// after the arcs, never a chevron, so `[data-route-arc]` counts n - 1 = `[data-route-dir]` + `[data-route-plane]`. An airport
// stop's legend row is `CODE · City` with its country's flag, already prepared by `routeStops`. With no flight the model has
// no `flights`, no arc gains an attribute and no plane group is drawn: the markup is byte for byte TR1as's.
//
// THE HINT (TR1aw, plan/tasks/TR1aw-trip-mode/SPEC.md R10). A typed item whose start cannot be drawn (a car trip with no home
// city, an air trip with no departure airport or one the airport table has no point for) gets one short sentence saying what
// to set (`TripRouteHint`, `data-route-hint`), in the Route section's place and drawn even when no Route is. It is its own
// component beside this one, so the Route section itself (and an untyped item's markup) is unchanged byte for byte (R14).
//
// ZOOM AND TOOLTIPS (owner 2027-01-01). The svg is wrapped in `TripRouteZoom`, a client component that finds it in the DOM
// and zooms its viewBox; this file still draws the whole svg on the server and hands the wrapper only the per-dot tips
// (`routeTips`: each stop's number, name, icon and date, the legend's own facts), never a coordinate.

import Link from 'next/link';
import { PLACE_MAP_LAND_FILL } from '@b8/contracts/places';
import { PIN_TREE_PATH } from '@/lib/places/pinGlyph';
import type { RouteMapModel } from '@/lib/places/routeMap';
import TripRouteZoom, { type RouteTipStop } from '@/components/TripRouteZoom';
import { routeAriaLabel, routeShown, type RouteHint, type RouteStop } from '@/lib/travel/routeStops';

/** The route's one colour (slate-700), for the dots, arcs and direction marks. */
export const ROUTE_HEX = '#334155';

export default function TripRouteMap({ stops, map }: { stops: readonly RouteStop[]; map: RouteMapModel | null }) {
  if (map === null || !routeShown(stops)) return null;
  return (
    <section data-trip-route="" data-route-frame={map.frame} className="mb-6 min-w-0">
      <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-gray-400">Route</h2>
      <TripRouteZoom tips={routeTips(stops, map)}>
      <svg role="img" aria-label={routeAriaLabel(stops)} viewBox={map.viewBox} className="block h-auto w-full max-w-[480px] rounded-lg border border-gray-100 bg-white">
        <g fill={PLACE_MAP_LAND_FILL} stroke="#ffffff" strokeWidth={map.landStrokeWidth} strokeLinejoin="round">
          {/* Index keys: the RSC payload carries React keys, and the outline names are the server's business, not the page's. */}
          {map.land.map((l, i) => <path key={i} d={l.d} />)}
        </g>
        <g fill="none" stroke={ROUTE_HEX} strokeOpacity={0.8} strokeWidth={map.strokeWidth} strokeLinecap="round" strokeLinejoin="round">
          {map.arcs.map((d, i) => {
            const flight = map.flights?.find((f) => f.arc === i);
            return flight === undefined
              ? <path key={`a${i}`} data-route-arc="" d={d} />
              : <path key={`a${i}`} data-route-arc="" data-route-flight="" d={d} strokeDasharray={flight.dash} />;
          })}
          {map.chevrons.map((d, i) => <path key={`c${i}`} data-route-dir="" d={d} />)}
        </g>
        {map.flights !== undefined ? (
          <g aria-hidden="true" fill={ROUTE_HEX} stroke="#ffffff" strokeWidth={1}>
            {map.flights.map((f) => <path key={`p${f.arc}`} data-route-plane="" data-heading={f.plane.heading} transform={f.plane.transform} d={f.plane.d} />)}
          </g>
        ) : null}
        <g aria-hidden="true">
          {map.dots.map((d) => (
            <g key={d.text} data-route-dot="" data-stops={d.stops ?? undefined}>
              <circle cx={d.cx} cy={d.cy} r={d.r} fill={ROUTE_HEX} />
              <text x={d.cx} y={d.cy} fontSize={d.fontSize} fill="#ffffff" textAnchor="middle" dominantBaseline="central" fontWeight={600}>{d.text}</text>
            </g>
          ))}
        </g>
      </svg>
      </TripRouteZoom>
      <ol data-route-legend="" className="mt-3 space-y-1 text-sm text-gray-700">
        {stops.map((s) => (
          <li key={s.n} data-route-stop={s.n} className="flex min-w-0 items-start gap-2">
            <span aria-hidden="true" className="w-5 shrink-0 text-right text-xs font-semibold leading-5 tabular-nums text-gray-500">{s.n}</span>
            <StopIcon stop={s} />
            <span className="min-w-0 break-words">{s.label}</span>
            {s.dateLabel !== null ? <span data-route-date="" className="ml-auto shrink-0 whitespace-nowrap text-xs leading-5 text-gray-500">{s.dateLabel}</span> : null}
          </li>
        ))}
      </ol>
    </section>
  );
}

/** One tooltip per dot, keyed by its drawn text ("3", or "1,5" for a point visited twice): the stops drawn there. */
function routeTips(stops: readonly RouteStop[], map: RouteMapModel): Record<string, RouteTipStop[]> {
  const byN = new Map(stops.map((s) => [s.n, s]));
  const tips: Record<string, RouteTipStop[]> = {};
  for (const d of map.dots) {
    tips[d.text] = d.text.split(',').flatMap((t) => {
      const s = byN.get(Number(t));
      return s === undefined ? [] : [{
        n: s.n, label: s.label, dateLabel: s.dateLabel,
        flag: s.icon.type === 'flag' ? s.icon.flag : null, tree: s.icon.type === 'tree',
      }];
    });
  }
  return tips;
}

/** The fixed-width icon slot: the flag, the park's fir tree (the map pins' own path), or empty for a US state. */
function StopIcon({ stop }: { stop: RouteStop }) {
  return (
    <span aria-hidden="true" className="flex h-5 w-5 shrink-0 items-center justify-center">
      {stop.icon.type === 'tree'
        ? <svg data-route-tree="" width={11} height={15} viewBox="0 0 24 33" className="text-emerald-600"><path d={PIN_TREE_PATH} fill="currentColor" /></svg>
        : stop.icon.type === 'flag' ? stop.icon.flag : null}
    </span>
  );
}


/**
 * TR1aw (R10): the one sentence under a typed item's Route (or in its place) when its start is unavailable; nothing for
 * `null`. It is never a stop and never a point. The `home` sentence links to /travel, where the home city is set.
 */
export function TripRouteHint({ hint }: { hint: RouteHint | null }) {
  if (hint === null) return null;
  return (
    <p data-route-hint={hint} className="mb-6 min-w-0 break-words text-sm text-gray-500">
      {hint === 'home'
        ? <>Set a home city on <Link href="/travel" className="underline underline-offset-2 hover:text-gray-800">Travel</Link> to start this route from home.</>
        : hint === 'airport' ? 'Pick a departure airport to start this route from it.' : 'The departure airport is not on the map yet.'}
    </p>
  );
}
