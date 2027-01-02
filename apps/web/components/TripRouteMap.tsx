// Travel (TR1as, plan/tasks/TR1as-trip-route-map/SPEC.md D5, D6; owner decisions D3, D4) — the "Route" section of
// /travel/[id]: the item's stops in visit order on the bundled outline map, cropped to fit them, numbered dots joined by
// curved arcs with a direction mark. ONE LIST (owner 2027-01-01): the ordered legend that sat under the map is gone; the
// Places box above carries each place's stop number (`routePlaceNumbers`), and the dot tooltips name every stop.
//
// A SERVER COMPONENT THAT DRAWS A FINISHED MODEL. The page derives the stops (`routeStops`) and the geometry (`routeMap`,
// server-only, the one new reader of the outlines) and hands both in; this file imports no outline and computes no
// coordinate, so the map's path text is in the HTML and none of the geometry is in a client bundle. No hook, no request,
// no clock: an inline edit's existing `router.refresh()` re-renders the page, and the Route follows.
//
// NOTHING WITH FEWER THAN TWO STOPS (D4, S6). No heading, no empty box, no "no route" sentence: the section is absent.
//
// THE ACCESSIBLE TEXT. The svg is one image named "Route: 1 Zqlyon, 2 Germany, …" (bare names, so commas only separate
// stops); its dots and numbers are hidden from assistive technology. The Places box lists the places with their dates.
//
// ONE NEUTRAL COLOUR. The route is slate-700 over the map's neutral land fill: no member colours, no visited shading. The
// section's own text follows the trip page's grays.
//
// FLIGHTS (TR1at, plan/tasks/TR1at-trip-flights/SPEC.md D5, D7, S7 as amended). A flight arc is the same path with
// `data-route-flight` and the model's dash; its mark is a plane (`data-route-plane`, with `data-heading`) in its own group
// after the arcs, never a chevron, so `[data-route-arc]` counts n - 1 = `[data-route-dir]` + `[data-route-plane]`. An airport
// stop's tooltip line is `CODE · City` with its country's flag, already prepared by `routeStops`. With no flight the model has
// no `flights`, no arc gains an attribute and no plane group is drawn: the markup is byte for byte TR1as's.
//
// THE HINT (TR1aw, plan/tasks/TR1aw-trip-mode/SPEC.md R10). A typed item whose start cannot be drawn (a car trip with no home
// city, an air trip with no departure airport or one the airport table has no point for) gets one short sentence saying what
// to set (`TripRouteHint`, `data-route-hint`), in the Route section's place and drawn even when no Route is. It is its own
// component beside this one, so the Route section itself (and an untyped item's markup) is unchanged byte for byte (R14).
//
// ZOOM AND TOOLTIPS (owner 2027-01-01). The svg is wrapped in `TripRouteZoom`, a client component that finds it in the DOM
// and zooms its viewBox; this file still draws the whole svg on the server and hands the wrapper only the per-dot tips
// (`routeTips`: each stop's number, name, icon and date), never a coordinate.
//
// FOCUS (TR1as3, plan/tasks/TR1as3-route-focus/SPEC.md F3 to F10, L1 to L5). When the model carries `focus`, the section
// gains `data-route-focus`, the svg draws only the crop's dots and arcs, then each edge arc (`data-route-edge-arc`) in the
// arcs group and each edge mark (`data-route-edge`, keyed by the far point's `data-stops`) after the planes: a plane or a
// chevron without the `data-route-plane` / `data-route-dir` of a real arc's mark, and the far stop's short name with a white
// halo. Inside a mark every stroke width is a style, not an attribute: the zoom wrapper counter-scales the whole mark about
// its glyph and divides every `stroke-width` attribute by the zoom, and both at once would thin the halo twice. The locator
// inset is HTML after the svg (the wrapper takes the first svg, so the inset is never zoomed), pointer-events none, 20 % of
// the width, in the corner the model chose. Without `focus` none of this is rendered and the bytes are TR1as's.

import Link from 'next/link';
import { PLACE_MAP_LAND_FILL } from '@b8/contracts/places';
import type { RouteMapModel } from '@/lib/places/routeMap';
import TripRouteZoom, { type RouteTipStop } from '@/components/TripRouteZoom';
import { routeAriaLabel, routeShown, type RouteHint, type RouteStop } from '@/lib/travel/routeStops';

/** The route's one colour (slate-700), for the dots, arcs and direction marks. */
export const ROUTE_HEX = '#334155';

/** TR1as3 L4: the inset's corner; the margin is a percentage MARGIN, so it is 2 % of the width on every side. */
const INSET_CORNER = { bl: 'bottom-0 left-0', br: 'bottom-0 right-0', tl: 'left-0 top-0' } as const;

export default function TripRouteMap({ stops, map }: { stops: readonly RouteStop[]; map: RouteMapModel | null }) {
  if (map === null || !routeShown(stops)) return null;
  return (
    <section data-trip-route="" data-route-frame={map.frame} data-route-focus={map.focus !== undefined ? '' : undefined} className="mb-6 min-w-0">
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
          {map.focus?.edges.map((e, i) => e.dash === null
            ? <path key={`e${i}`} data-route-arc="" data-route-edge-arc="" d={e.d} />
            : <path key={`e${i}`} data-route-arc="" data-route-edge-arc="" data-route-flight="" d={e.d} strokeDasharray={e.dash} />)}
          {map.chevrons.map((d, i) => <path key={`c${i}`} data-route-dir="" d={d} />)}
        </g>
        {map.flights !== undefined ? (
          <g aria-hidden="true" fill={ROUTE_HEX} stroke="#ffffff" strokeWidth={1}>
            {map.flights.map((f) => <path key={`p${f.arc}`} data-route-plane="" data-heading={f.plane.heading} transform={f.plane.transform} d={f.plane.d} />)}
          </g>
        ) : null}
        {map.focus !== undefined ? map.focus.edges.map((e, i) => (
          <g key={`m${i}`} data-route-edge="" data-stops={e.stops} aria-hidden="true">
            {e.plane !== null
              ? <path data-edge-glyph="" transform={e.plane.transform} d={e.plane.d} fill={ROUTE_HEX} stroke="#ffffff" style={{ strokeWidth: 1 }} />
              : <path data-edge-glyph="" d={e.chevron ?? ''} fill="none" stroke={ROUTE_HEX} strokeLinecap="round" strokeLinejoin="round" style={{ strokeWidth: Number(map.strokeWidth) }} />}
            <text x={e.label.x} y={e.label.y} fontSize={map.focus?.labelSize} fontWeight={600} fill={ROUTE_HEX} textAnchor={e.label.anchor}
              dominantBaseline="central" stroke="#ffffff" strokeLinejoin="round" paintOrder="stroke" style={{ strokeWidth: Number(map.focus?.halo) }}>{e.label.text}</text>
          </g>
        )) : null}
        <g aria-hidden="true">
          {map.dots.map((d) => (
            <g key={d.text} data-route-dot="" data-stops={d.stops ?? undefined}>
              <circle cx={d.cx} cy={d.cy} r={d.r} fill={ROUTE_HEX} />
              <text x={d.cx} y={d.cy} fontSize={d.fontSize} fill="#ffffff" textAnchor="middle" dominantBaseline="central" fontWeight={600}>{d.text}</text>
            </g>
          ))}
        </g>
      </svg>
      {map.focus?.inset ? (
        <div data-route-inset="" data-corner={map.focus.inset.corner} aria-hidden="true"
          className={`pointer-events-none absolute ${INSET_CORNER[map.focus.inset.corner]} m-[2%] w-[20%] overflow-hidden rounded border border-gray-200 bg-white`}>
          <svg viewBox={map.focus.inset.viewBox} className="block h-auto w-full">
            <path d={map.focus.inset.land} fill={PLACE_MAP_LAND_FILL} />
            {map.focus.inset.dots.map((d, i) => <circle key={i} data-inset-dot="" cx={d.cx} cy={d.cy} r={map.focus?.inset?.r} fill={ROUTE_HEX} />)}
            <rect data-inset-focus="" x={map.focus.inset.rect.x} y={map.focus.inset.rect.y} width={map.focus.inset.rect.width} height={map.focus.inset.rect.height}
              fill="none" stroke={ROUTE_HEX} strokeWidth={map.focus.inset.strokeWidth} />
          </svg>
        </div>
      ) : null}
      </TripRouteZoom>
    </section>
  );
}

/** One tooltip per dot, keyed by its drawn text ("3", or "1,5" for a point visited twice): the stops drawn there. */
function routeTips(stops: readonly RouteStop[], map: RouteMapModel): Record<string, RouteTipStop[]> {
  const byN = new Map(stops.map((s) => [s.n, s]));
  const tips: Record<string, RouteTipStop[]> = {};
  // TR1as3 F9: an edge mark's tip is keyed by its far point's `data-stops`, the same text a dot there would have drawn.
  const keys = [...map.dots.map((d) => d.text), ...(map.focus?.edges.map((e) => e.stops) ?? [])];
  for (const key of keys) {
    tips[key] = key.split(',').flatMap((t) => {
      const s = byN.get(Number(t));
      return s === undefined ? [] : [{
        n: s.n, label: s.label, dateLabel: s.dateLabel,
        flag: s.icon.type === 'flag' ? s.icon.flag : null, tree: s.icon.type === 'tree',
      }];
    });
  }
  return tips;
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
