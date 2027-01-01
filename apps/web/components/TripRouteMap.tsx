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

import { PLACE_MAP_LAND_FILL } from '@b8/contracts/places';
import { PIN_TREE_PATH } from '@/lib/places/pinGlyph';
import type { RouteMapModel } from '@/lib/places/routeMap';
import { routeAriaLabel, routeShown, type RouteStop } from '@/lib/travel/routeStops';

/** The route's one colour (slate-700), for the dots, arcs and direction marks. */
export const ROUTE_HEX = '#334155';

export default function TripRouteMap({ stops, map }: { stops: readonly RouteStop[]; map: RouteMapModel | null }) {
  if (map === null || !routeShown(stops)) return null;
  return (
    <section data-trip-route="" data-route-frame={map.frame} className="mb-6 min-w-0">
      <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-gray-400">Route</h2>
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
