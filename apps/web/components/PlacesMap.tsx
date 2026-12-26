// Places (PL1) — the map at the top of /places: bundled outlines and one pin per member per visited
// place. A server component: the geometry is rendered into the page's HTML and never shipped as
// script, so the outlines do not enter any client bundle, and no request leaves the origin (D2).
//
// THIS IS THE ONLY COMPONENT THAT IMPORTS THE GEOMETRY MODULES (PL1-UI7), so the paths load on this
// page alone.
//
// TWO LAYERS. The outlines are an SVG that scales with the map's width. The pins are HTML laid over
// it, a fixed `PIN_PX` across on every screen (owner option C, A6): a pin drawn in map units would be
// a speck on a phone. Each place's pins are one row, positioned at the place's anchor as a percentage
// of the box (`rowPosition`), the pins side by side in member-id order (`layoutPins`). The position
// is the one place this page uses an inline style: it is data, a different value for every row.
//
// In the installed app a country or state pin is a circle (a park is a fir tree, below), filled with the member's palette
// colour and ringed in white so it reads over land. It carries no letter (owner 2026-12-16): the
// chips under the map pair each colour with a name, and the lists below are the text equivalent.
// Palette hexes come from the contracts module, never from here.
//
// The map is one image to assistive technology (`role="img"` on the box holding both layers), named
// with the view and every member's count; the lists below it are its text equivalent (S14).
//
// FILLS (PL1a). Each outline is painted from `mapFill` (`lib/places/fill.ts`), which does all the
// counting. In Everyone view a visited region takes its ramp step's slate class and has no `fill`
// attribute, so the class alone decides its colour (a `fill` left beside it would be overruled by the
// CSS anyway and only hide a missing class). In focus view the focused member's regions take their
// palette hex and everything else stays land grey; only that member's park and planned pins are drawn
// (their filled countries and states need no pin, owner 2026-12-26), and the far
// parks note lists only their parks. Every outline keeps the white stroke, so a filled region is
// still separated from its neighbours. The legend sits under the map, inside the figure, and only in
// Everyone view when something on this map is filled.
//
// ZOOM (owner 2026-12-16). The box is wrapped in `PlacesMapZoom`, a client component that never sees
// the geometry: it transforms the `data-zoom-layer` div holding both layers and publishes the scale as
// `--map-z`. Pin rows divide their size by it and outline strokes divide their width by it, so pins
// stay `PIN_PX` and borders stay hairlines at any zoom. Keyed by view, so World/US starts at 1×.
//
// PLANNED PLACES (PL2). A member who planned a place and has no visit there gets a HOLLOW pin in their
// colour: an outlined teardrop in the browser, an outlined dot in the installed app, never a fill and
// never a region shade. `lib/places/planPins.ts` lays the hollow pins out with the filled pins in one row
// per place, by member id. A hollow pin carries `data-plan-pin` and never `data-pin`, so every PL1 count
// of `[data-pin]` is unchanged; with no hollow pin the rows are PL1's own and the markup is byte-identical
// (PL2-UI2). The "Planned" legend entry shows only when this map draws at least one hollow pin.
//
// TOOLTIPS (owner 2026-12-24). The zoom wrapper gets each row's tooltip as data and shows it on hover or
// tap, so the pins' own markup is unchanged.
//
// TRAVEL ITEMS (TV1b, SPEC-TV1b.md Q17). The Travel page passes `facts`, the derived travel map, and
// `visits` built from its visited facts (`lib/travel/travelMap.ts`). The hollow pins and the tooltips
// come from those facts: a planned fact draws a hollow pin unless the same member visited the same
// place, and a tooltip line reads the item's period label.
//
// ONE PATH (TV1d). Until TV1d the map also took place plans and built hollow pins and tooltips from
// them when no `facts` were given. That path served the old /places page only and went with the old
// place model, so `facts` is now the only source of hollow pins and tooltips. For the same facts the
// markup is exactly what the facts path drew before. Left out, it is no facts: the filled pins of
// `visits` alone, no hollow pin (the PL1 map and fill tests render it so).

import { Fragment } from 'react';
import { PIN_PALETTE, PLACE_MAP_LAND_FILL, PLACE_MAP_PAGE_BACKGROUND, type PlaceMember, type PlaceVisit } from '@b8/contracts/places';
import type { PlaceMapView } from '@b8/contracts/places';
import { mapWorld } from '@/lib/places/mapWorld';
import { mapUs } from '@/lib/places/mapUs';
import { PIN_PX, farParksVisited, rowPosition } from '@/lib/places/pins';
import { drawsHollowPin, layoutPlanPins } from '@/lib/places/planPins';
import { FILL_RAMP, LEGEND_PREFIX, mapFill } from '@/lib/places/fill';
import PlacesMapZoom from '@/components/PlacesMapZoom';
import type { TravelMapFact } from '@b8/contracts/travel';
import { travelHollowPins, travelPinTips } from '@/lib/travel/travelMap';

// Browser pins (owner 2026-12-16): outside the installed app each pin is a teardrop, `PIN_PX` wide and
// `PIN_GLYPH_H` tall, lifted by half its height so the tip, not the middle, sits on the place. A
// country or state carries a white dot. The installed app (`standalone`) keeps the round dots above;
// both are in the HTML and CSS picks one.
//
// A PARK IS A FIR TREE (owner 2026-12-24), in the browser AND the installed app: the same box as the
// teardrop, its trunk on the place where the teardrop's tip would be. The park's square `data-pin`
// span stays in the markup, never shown, so every `[data-pin]` count is unchanged.
const PIN_GLYPH_H = 22;
const PIN_GLYPH_PATH = 'M12 1C5.9 1 1 5.9 1 12c0 8.3 9.6 17.6 10.3 18.3a1 1 0 0 0 1.4 0C13.4 29.6 23 20.3 23 12 23 5.9 18.1 1 12 1z';
const PIN_TREE_PATH = 'M12 1l6 9h-3l5 7h-3l5 8h-8.5v6h-3v-6H2l5-8H4l5-7H6z';

export default function PlacesMap({ view, members, visits, who = null, facts = [] }: {
  view: PlaceMapView; members: PlaceMember[]; visits: PlaceVisit[]; who?: number | null;
  /** TV1b: the travel map's facts; they decide the hollow pins and the tooltips (the only path since TV1d). */
  facts?: readonly TravelMapFact[];
}) {
  const geo = view === 'us' ? mapUs : mapWorld;
  const fill = mapFill(view, members, visits, who);
  const rows = layoutPlanPins(geo, fill.pinned, travelHollowPins(facts, who));
  const planned = drawsHollowPin(rows);
  const byId = new Map(members.map((m) => [m.id, m]));
  const far = view === 'us' ? farParksVisited(fill.shown) : [];
  const focused = who === null ? undefined : byId.get(who);
  const focusHex = (PIN_PALETTE.find((c) => c.key === focused?.pinColor) ?? PIN_PALETTE[0]).hex;
  return (
    <figure className="mb-4">
      <PlacesMapZoom key={view} tips={travelPinTips(rows, members, facts)}>
      <div data-map={view} role="img" aria-label={fill.label} data-who={who === null ? 'all' : String(who)}
        className="relative overflow-hidden rounded-xl border border-gray-200">
        <div data-zoom-layer="" className="relative origin-top-left">
        <svg viewBox={geo.viewBox} aria-hidden="true" className="block h-auto w-full [&_path]:[stroke-width:calc(0.5px/var(--map-z,1))]">
          {geo.otherLand ? <path d={geo.otherLand} fill={PLACE_MAP_LAND_FILL} stroke={PLACE_MAP_PAGE_BACKGROUND} strokeWidth={0.5} /> : null}
          {Object.entries(geo.outlines).map(([code, path]) => {
            const region = fill.regions.get(code);
            const ramp = region && region.step !== 'member' ? FILL_RAMP[region.step - 1] : undefined;
            return (
              <path key={code} data-outline={code} d={path}
                fill={ramp ? undefined : region ? focusHex : PLACE_MAP_LAND_FILL}
                stroke={PLACE_MAP_PAGE_BACKGROUND} strokeWidth={0.5}
                data-visited={region ? region.visited : 0} data-fill-step={region ? region.step : 0}
                className={ramp?.fillClass} />
            );
          })}
        </svg>
        {rows.map((row) => (
          <span key={`${row.kind}-${row.code}`} data-pin-row={`${row.kind}-${row.code}`} style={rowPosition(geo, row)}
            className="absolute flex -translate-x-1/2 -translate-y-1/2 gap-1.5 [scale:calc(1/var(--map-z,1))]">
            {row.pins.map(({ memberId, planned: hollow }) => {
              const member = byId.get(memberId);
              if (!member) return null;
              const colour = PIN_PALETTE.find((c) => c.key === member.pinColor) ?? PIN_PALETTE[0];
              if (hollow) {
                return (
                  <Fragment key={memberId}>
                    <span data-plan-pin="" data-member={memberId} data-kind={row.kind} data-code={row.code}
                      style={{ borderColor: colour.hex }}
                      className={`hidden h-4 w-4 shrink-0 border-[3px] ring-2 ring-white ${row.shape === 'square' ? 'rounded-[3px]' : 'standalone:block rounded-full'}`} />
                    <svg data-plan-pin-glyph="" width={PIN_PX} height={PIN_GLYPH_H} viewBox="0 0 24 33" aria-hidden="true"
                      className={`block shrink-0 -translate-y-[11px] drop-shadow-[0_0_1px_rgb(255_255_255)]${row.shape === 'square' ? '' : ' standalone:hidden'}`}>
                      {row.shape === 'square'
                        ? <path d={PIN_TREE_PATH} fill="#fff" stroke={colour.hex} strokeWidth={2.5} strokeLinejoin="round" />
                        : <>
                            <path d={PIN_GLYPH_PATH} fill="none" stroke={colour.hex} strokeWidth={2.5} strokeLinejoin="round" />
                            <circle cx={12} cy={12} r={3.5} fill="none" stroke={colour.hex} strokeWidth={2} />
                          </>}
                    </svg>
                  </Fragment>
                );
              }
              return (
                <Fragment key={memberId}>
                  <span data-pin="" data-member={memberId} data-kind={row.kind} data-code={row.code} data-fill={colour.hex}
                    style={{ backgroundColor: colour.hex }}
                    className={`hidden h-4 w-4 shrink-0 ring-2 ring-white ${row.shape === 'square' ? 'rounded-[3px]' : 'standalone:block rounded-full'}`} />
                  <svg data-pin-glyph="" width={PIN_PX} height={PIN_GLYPH_H} viewBox="0 0 24 33" aria-hidden="true"
                    className={`block shrink-0 -translate-y-[11px] drop-shadow-[0_1px_1.5px_rgb(0_0_0/0.35)]${row.shape === 'square' ? '' : ' standalone:hidden'}`}>
                    {row.shape === 'square'
                      ? <path d={PIN_TREE_PATH} fill={colour.hex} stroke="#fff" strokeWidth={1.5} strokeLinejoin="round" />
                      : <>
                          <path d={PIN_GLYPH_PATH} fill={colour.hex} stroke="#fff" strokeWidth={1.5} strokeLinejoin="round" />
                          <circle cx={12} cy={12} r={4.25} fill="#fff" />
                        </>}
                  </svg>
                </Fragment>
              );
            })}
          </span>
        ))}
        </div>
      </div>
      </PlacesMapZoom>
      {fill.legend.length ? (
        <p data-legend="" className="mt-2 text-xs text-gray-500">
          {LEGEND_PREFIX}{' '}
          {fill.legend.map((s, i) => (
            <Fragment key={s.step}>
              {i > 0 ? ' · ' : null}
              <span data-legend-step={s.step} className="inline-flex items-center gap-1 whitespace-nowrap align-middle">
                <span aria-hidden="true" className={`inline-block h-2.5 w-2.5 rounded-sm ${s.swatchClass}`} />
                {s.label}
              </span>
            </Fragment>
          ))}
        </p>
      ) : null}
      {planned ? (
        <p data-plan-legend="" className="mt-2 inline-flex items-center gap-1 text-xs text-gray-500">
          <span aria-hidden="true" className="inline-block h-2.5 w-2.5 rounded-full border-2 border-gray-500" />
          Planned
        </p>
      ) : null}
      {far.length ? <figcaption data-far-parks="" className="mt-2 text-xs text-gray-400">Not on this map: {far.join(', ')}</figcaption> : null}
    </figure>
  );
}
