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
// Since 2026-12-29 each place draws ONE glyph (see `PinGlyph` below): a dot for a country or state, a fir tree for a
// park, split into one slice per member in their palette colour. It carries no letter (owner 2026-12-16): the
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
// palette hex and everything else stays land grey; only that member's pins are drawn (every
// one of them, owner 2026-12-30: a small country's fill alone cannot be seen), and the far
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
// colour: their slice of the place's glyph is an outline on white, never a fill, and the region is
// never shaded. `lib/places/planPins.ts` lays the hollow pins out with the filled pins in one row
// per place, by member id. A hollow pin carries `data-plan-pin` and never `data-pin`, so every PL1 count
// of `[data-pin]` is unchanged; with no hollow pin the rows are PL1's own and the markup is byte-identical
// (PL2-UI2). The "Planned" legend entry shows only when this map draws at least one hollow pin.
//
// TOOLTIPS (owner 2026-12-24). The zoom wrapper gets each row's tooltip as data and shows it on hover or
// tap, so the pins' own markup is unchanged.
// Since 2026-12-29 every outline (countries on World, states on US) has a tip too, keyed `outline-<code>`
// (`lib/places/outlineTips.ts`); the wrapper finds it from the outline's `data-outline`.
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
//
// CITIES (PL3). Between the outlines and the pins sits one more SVG, the city layer: every city of the
// view's generated city module (`mapWorldCities`, `mapUsCities`), a dot and a label, grouped by the
// level it shows from. The layer has no viewBox and is COUNTER-ZOOMED as a whole: it is `--map-z`
// times the zoom layer's size and scaled back by 1/`--map-z`, so inside it one user unit is one screen
// pixel at every zoom. A city is placed by percentage, which lands on the same point of the map
// either way, and its dot and label are drawn at their plain pixel sizes (an 11 px font is laid out
// as 11 px, never as a sub-pixel font scaled up, which made browsers measure and hint it oddly at
// 32x). All four levels are in the HTML and none is visible until the zoom wrapper sets
// `data-city-level` on the zoom layer: each level's group is `hidden` and its class turns it back on
// under every `data-city-level` at or above it (`CITY_TIER_CLASS`), so the wrapper needs no city data
// and the list never reaches a client bundle. A label that would sit under a pin row this render draws
// moves to a later level, or is left out (`citiesClearOfPins`); a pin not drawn (a country in focus
// view) hides nothing. The layer is decoration: hidden from assistive technology, never a pointer
// target, no link, no title, nothing in the tooltips. Its colours and sizes are `lib/places/cityStyle.ts`.
//
// CITY PINS (PL4, plan/tasks/PL4-travel-cities/SPEC.md R16, R17). The household's own cities (`cityFacts`, the travel
// map's resolved cities) are drawn as their own rows of pins at their own points (`lib/places/cityPins.ts`), after the
// place rows, OUTSIDE the city label layer and its level groups. A row shows only from the first city level's zoom up
// (`CITY_PIN_ROW_GATE`); below it the city only shades its parent. A city pin is a DIAMOND in the
// member's colour, filled when visited and outlined when planned, the same 16 px box and 22 px step as every pin, in the
// browser and the installed app alike: visibly not a circle, a teardrop or a tree. It carries `data-city-pin` and never
// `data-pin` or `data-plan-pin`, so every existing pin count, and the markup of a map with no city, is unchanged. Its row
// counts as a drawn row for the label layer, so a label under a city pin moves or is left out as for any pin, and its
// tooltip names the city ('Zqtown, Illinois') with one line per member linking the item. A parent supported only by
// resolved cities is shaded but draws no pin of its own (`pinless`, `pinnedVisits`).

// TERRITORIES (PL5, plan/tasks/PL5-travel-territories/SPEC.md R5 to R8). The World geometry's `outlines` also holds one
// outline per territory that survives the generator's step filter, keyed by the territory's code, which is never a
// country's. Each is drawn, filled and tipped by exactly the code above: `mapFill` fills countries and territories alike,
// the pins draw a territory's row as `territory-<code>`, and the outline tip names it. A territory with no outline is
// pin-only, and keeps its filled pin in every view, because nothing else
// would mark it. For the same reason a pin-only territory known only through a city (a pinless fact) keeps
// its pin row, filled or hollow, at every zoom: the outlines also go to `pinnedVisits` and `travelHollowPins` (G3 B1).
// The US view draws no territory at all.

import { Fragment, type CSSProperties, type ReactNode } from 'react';
import { PIN_PALETTE, PLACE_MAP_LAND_FILL, PLACE_MAP_PAGE_BACKGROUND, type PlaceMember, type PlaceVisit } from '@b8/contracts/places';
import type { PlaceMapView } from '@b8/contracts/places';
import { mapWorld } from '@/lib/places/mapWorld';
import { mapUs } from '@/lib/places/mapUs';
import { mapWorldCities } from '@/lib/places/mapWorldCities';
import { mapUsCities } from '@/lib/places/mapUsCities';
import { citiesByLevel, citiesClearOfPins, drawnRows } from '@/lib/places/cityLayer';
import {
  CITY_BASELINE_PX, CITY_DOT, CITY_DOT_PX, CITY_FONT_PX, CITY_HALO, CITY_HALO_PX, CITY_LABEL_GAP_PX, CITY_RING, CITY_RING_PX, CITY_TEXT,
  counterZoomScale, counterZoomSize,
} from '@/lib/places/cityStyle';
import { CITY_ZOOMS } from '@/lib/places/zoomRules';
import { PIN_PX, PIN_STEP_PX, OPEN_PARK_FILL, farParksVisited, openParkTipKey, openParkTips, openParks, rowPosition } from '@/lib/places/pins';
import { drawsHollowPin, layoutPlanPins } from '@/lib/places/planPins';
import { FILL_RAMP, LEGEND_PREFIX, PLAN_STRIPE_HEX, mapFill, plannedRegions, type PlannedPlace } from '@/lib/places/fill';
import PlacesMapZoom from '@/components/PlacesMapZoom';
import type { TravelMapFact } from '@b8/contracts/travel';
import { pinnedVisits, travelHollowPins, travelPinTips } from '@/lib/travel/travelMap';
import type { TravelMapCityFact } from '@b8/contracts/travel';
import { cityPinTips, layoutCityPins } from '@/lib/places/cityPins';
import { glyphSlices, PIN_TREE_PATH, type GlyphPart } from '@/lib/places/pinGlyph';
import { outlineTips } from '@/lib/places/outlineTips';

// ONE GLYPH PER PLACE (owner 2026-12-29: the map was crowded with a teardrop per member per place). A place's row
// still holds one hidden `data-pin` / `data-plan-pin` span per member (every count and test keyed on them is
// unchanged), and draws ONE small glyph: a 12 px dot for a country or state, a 12 px fir tree for a park, centred
// on the place (a tree stands on it). The glyph is split into equal shares (pie slices of a dot, horizontal bands of a tree),
// one per member in id order, each in that member's colour: filled when they went, an outline on white when they
// only planned it. A white halo rings the glyph so it reads over any shade. Browser and installed app draw the same glyph.
const DOT_PX = 12;
const TREE_H = 17;
const DOT_PATH = 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z';
const DOT_PLAN_PATH = 'M12 4.5a7.5 7.5 0 1 0 0 15a7.5 7.5 0 1 0 0-15z';
/** One row is one glyph wide, whatever the number of members, for the edge clamp. */
const ONE_GLYPH = [0] as const;

function PinGlyph({ id, tree, parts }: { id: string; tree: boolean; parts: readonly GlyphPart[] }) {
  const slices = glyphSlices(parts, tree);
  const allPlanned = parts.every((p) => p.planned);
  return (
    <svg data-pin-glyph={allPlanned ? undefined : ''} data-plan-pin-glyph={allPlanned ? '' : undefined}
      width={DOT_PX} height={tree ? TREE_H : DOT_PX} viewBox={tree ? '0 0 24 33' : '0 0 24 24'} aria-hidden="true"
      className={`block shrink-0 drop-shadow-[0_0.5px_1px_rgb(0_0_0/0.3)]${tree ? ' -translate-y-2' : ''}`}>
      {slices[1] ? (
        <defs>
          {slices.map((sl, i) => <clipPath key={i} id={`${id}-${i}`}><path d={sl.clip ?? ''} /></clipPath>)}
        </defs>
      ) : null}
      {tree
        ? <path d={PIN_TREE_PATH} fill="#fff" stroke="#fff" strokeWidth={4} strokeLinejoin="round" />
        : <circle cx={12} cy={12} r={11.5} fill="#fff" />}
      {slices.map((sl, i) => (
        <g key={i} clipPath={sl.clip ? `url(#${id}-${i})` : undefined}>
          {sl.planned
            ? <path d={tree ? PIN_TREE_PATH : DOT_PLAN_PATH} fill="none" stroke={sl.hex} strokeWidth={tree ? 2.5 : 3} strokeLinejoin="round" />
            : <path d={tree ? PIN_TREE_PATH : DOT_PATH} fill={sl.hex} />}
        </g>
      ))}
    </svg>
  );
}

// The city layer's styles. The layer's own style is the counter-zoom (see the header). The group
// styles are inherited by every dot or label of a level, so each city is only its position and its
// name. `--city-r` carries the dot's radius to each circle's `r` (the dots group's class), because `r`
// itself is not inherited.
const CITY_LEVELS = [1, 2, 3, 4] as const;
// Written out in full, one literal per level, so Tailwind finds every class in this file.
const CITY_TIER_CLASS: Record<(typeof CITY_LEVELS)[number], string> = {
  1: "hidden [[data-city-level='1']_&]:inline [[data-city-level='2']_&]:inline [[data-city-level='3']_&]:inline [[data-city-level='4']_&]:inline",
  2: "hidden [[data-city-level='2']_&]:inline [[data-city-level='3']_&]:inline [[data-city-level='4']_&]:inline",
  3: "hidden [[data-city-level='3']_&]:inline [[data-city-level='4']_&]:inline",
  4: "hidden [[data-city-level='4']_&]:inline",
};
// A city pin row shows only once the map is zoomed to the first city level (CITY_ZOOMS[0]); at lower zoom the city
// still shades its parent. `flex` is the row's display, so the gate turns it back on as flex, not inline.
const CITY_PIN_ROW_GATE = "hidden [[data-city-level='1']_&]:flex [[data-city-level='2']_&]:flex [[data-city-level='3']_&]:flex [[data-city-level='4']_&]:flex";
const CITY_LAYER_STYLE: CSSProperties = {
  width: counterZoomSize, height: counterZoomSize, transform: counterZoomScale, transformOrigin: '0 0', fontSize: `${CITY_FONT_PX}px`,
};
const CITY_DOTS_STYLE = {
  fill: CITY_DOT, stroke: CITY_RING, strokeWidth: `${CITY_RING_PX}px`, '--city-r': `${CITY_DOT_PX / 2}px`,
} as CSSProperties;
const CITY_LABELS_STYLE: CSSProperties = {
  fill: CITY_TEXT, stroke: CITY_HALO, strokeWidth: `${CITY_HALO_PX}px`, strokeLinejoin: 'round', paintOrder: 'stroke',
  transform: `translate(${CITY_LABEL_GAP_PX}px,${CITY_BASELINE_PX}px)`,
};
/** A city's map position as a share of the box, the one rounding of it at render (to a thousandth of a percent). */
const pct = (v: number, of: number) => `${Number(((v / of) * 100).toFixed(3))}%`;

export default function PlacesMap({ view, members, visits, who = null, facts = [], cityFacts = [], beside = null }: {
  view: PlaceMapView; members: PlaceMember[]; visits: PlaceVisit[]; who?: number | null;
  /** Drawn on the left of the legend row under the map (owner 2026-12-31: the member chips), legends on the right. */
  beside?: ReactNode;
  /** TV1b: the travel map's facts; they decide the hollow pins and the tooltips (the only path since TV1d). */
  facts?: readonly TravelMapFact[];
  /** PL4: the travel map's resolved cities; each draws its own pin row at its own point. */
  cityFacts?: readonly TravelMapCityFact[];
}) {
  const geo = view === 'us' ? mapUs : mapWorld;
  const fill = mapFill(view, members, visits, who);
  const rows = layoutPlanPins(geo, pinnedVisits(fill.pinned, facts, geo.outlines), travelHollowPins(facts, who, geo.outlines));
  const cityRows = layoutCityPins(geo, cityFacts, who);
  const byId = new Map(members.map((m) => [m.id, m]));
  // Owner 2027-01-01: a country / territory / US state someone plans and nobody shown has visited is striped.
  const plannedFacts: PlannedPlace[] = [];
  for (const f of facts) if (f.status === 'planned') plannedFacts.push({ memberId: f.memberId, kind: f.kind, code: f.code });
  const striped = plannedRegions(plannedFacts, [...byId.keys()], view, who, fill.regions);
  const hollowPins = drawsHollowPin(rows);
  const planned = hollowPins || striped.size > 0;
  // A park nobody shown has been to or planned: a muted grey tree, drawn under the coloured pins (owner 2026-12-29).
  // Its tip names the park and offers "Plan a trip" (owner 2026-12-30).
  const open = openParks(geo, rows, new Set(byId.keys()));
  const far = view === 'us' ? farParksVisited(fill.shown) : [];
  const focused = who === null ? undefined : byId.get(who);
  const focusHex = (PIN_PALETTE.find((c) => c.key === focused?.pinColor) ?? PIN_PALETTE[0]).hex;
  const stripeHex = who === null ? PLAN_STRIPE_HEX : focusHex;
  const hatchId = `plan-hatch-${view}`;
  const tiers = citiesByLevel(citiesClearOfPins((view === 'us' ? mapUsCities : mapWorldCities).cities,
    drawnRows([...rows, ...cityRows], new Set(byId.keys())), CITY_ZOOMS, PIN_PX, PIN_STEP_PX));
  return (
    <figure className="mb-4">
      <PlacesMapZoom key={view} tips={{ ...outlineTips(view, geo, members, fill.shown, facts, who), ...travelPinTips(rows, members, facts), ...openParkTips(open), ...(cityRows.length === 0 ? {} : cityPinTips(cityRows, members, cityFacts)) }}>
      <div data-map={view} role="img" aria-label={fill.label} data-who={who === null ? 'all' : String(who)}
        className="relative overflow-hidden rounded-xl border border-gray-200">
        <div data-zoom-layer="" className="relative origin-top-left">
        <svg viewBox={geo.viewBox} aria-hidden="true" className="block h-auto w-full [&_path]:[stroke-width:calc(0.5px/var(--map-z,1))]">
          {striped.size > 0 ? (
            <defs>
              <pattern id={hatchId} data-plan-hatch="" patternUnits="userSpaceOnUse" width={4} height={4} patternTransform="rotate(45)">
                <rect width={4} height={4} fill={PLACE_MAP_LAND_FILL} />
                <rect width={1.6} height={4} fill={stripeHex} />
              </pattern>
            </defs>
          ) : null}
          {geo.otherLand ? <path d={geo.otherLand} fill={PLACE_MAP_LAND_FILL} stroke={PLACE_MAP_PAGE_BACKGROUND} strokeWidth={0.5} /> : null}
          {Object.entries(geo.outlines).map(([code, path]) => {
            const region = fill.regions.get(code);
            const ramp = region && region.step !== 'member' ? FILL_RAMP[region.step - 1] : undefined;
            const hatched = striped.has(code);
            return (
              <path key={code} data-outline={code} d={path} data-planned={hatched ? '' : undefined}
                fill={ramp ? undefined : region ? focusHex : hatched ? `url(#${hatchId})` : PLACE_MAP_LAND_FILL}
                stroke={PLACE_MAP_PAGE_BACKGROUND} strokeWidth={0.5}
                data-visited={region ? region.visited : 0} data-fill-step={region ? region.step : 0}
                className={ramp?.fillClass} />
            );
          })}
        </svg>
        <svg data-city-layer="" aria-hidden="true" className="pointer-events-none absolute left-0 top-0 overflow-visible" style={CITY_LAYER_STYLE}>
          {CITY_LEVELS.map((level) => {
            const tier = tiers[level - 1];
            return (
              <g key={level} data-tier={level} className={CITY_TIER_CLASS[level]}>
                <g style={CITY_DOTS_STYLE} className="[&>circle]:[r:var(--city-r)]">
                  {tier.map(([, x, y], i) => <circle key={i} cx={pct(x, geo.width)} cy={pct(y, geo.height)} />)}
                </g>
                <g style={CITY_LABELS_STYLE}>
                  {tier.map(([name, x, y], i) => <text key={i} x={pct(x, geo.width)} y={pct(y, geo.height)}>{name}</text>)}
                </g>
              </g>
            );
          })}
        </svg>
        {open.map((park) => (
          <span key={`open-${park.code}`} data-open-park={park.code} data-pin-row={openParkTipKey(park.code)} style={rowPosition(geo, { ...park, pins: ONE_GLYPH })}
            className="absolute flex -translate-x-1/2 -translate-y-1/2 [scale:calc(1/var(--map-z,1))]">
            <svg data-open-park-glyph="" width={DOT_PX} height={TREE_H} viewBox="0 0 24 33" aria-hidden="true" className="block shrink-0 -translate-y-2">
              <path d={PIN_TREE_PATH} fill="#fff" stroke="#fff" strokeWidth={4} strokeLinejoin="round" />
              <path d={PIN_TREE_PATH} fill={OPEN_PARK_FILL} />
            </svg>
          </span>
        ))}
        {rows.map((row) => {
          const parts = row.pins.flatMap(({ memberId, planned: hollow }) => {
            const member = byId.get(memberId);
            if (!member) return [];
            return [{ memberId, hollow: !!hollow, hex: (PIN_PALETTE.find((c) => c.key === member.pinColor) ?? PIN_PALETTE[0]).hex }];
          });
          if (!parts[0]) return null;
          return (
            <span key={`${row.kind}-${row.code}`} data-pin-row={`${row.kind}-${row.code}`} style={rowPosition(geo, { ...row, pins: ONE_GLYPH })}
              className="absolute flex -translate-x-1/2 -translate-y-1/2 [scale:calc(1/var(--map-z,1))]">
              {parts.map(({ memberId, hollow, hex }) => hollow
                ? <span key={memberId} data-plan-pin="" data-member={memberId} data-kind={row.kind} data-code={row.code}
                    style={{ borderColor: hex }}
                    className={`hidden h-4 w-4 shrink-0 border-[3px] ring-2 ring-white ${row.shape === 'square' ? 'rounded-[3px]' : 'rounded-full'}`} />
                : <span key={memberId} data-pin="" data-member={memberId} data-kind={row.kind} data-code={row.code} data-fill={hex}
                    style={{ backgroundColor: hex }}
                    className={`hidden h-4 w-4 shrink-0 ring-2 ring-white ${row.shape === 'square' ? 'rounded-[3px]' : 'rounded-full'}`} />)}
              <PinGlyph id={`pg-${row.kind}-${row.code}`} tree={row.shape === 'square'}
                parts={parts.map((p) => ({ hex: p.hex, planned: p.hollow }))} />
            </span>
          );
        })}
        {cityRows.map((row) => (
          <span key={row.key} data-pin-row={row.key} data-city-row="" style={rowPosition(geo, row)}
            className={`${CITY_PIN_ROW_GATE} absolute -translate-x-1/2 -translate-y-1/2 gap-1.5 [scale:calc(1/var(--map-z,1))]`}>
            {row.pins.map(({ memberId, planned: hollow }) => {
              const member = byId.get(memberId);
              if (!member) return null;
              const colour = PIN_PALETTE.find((c) => c.key === member.pinColor) ?? PIN_PALETTE[0];
              return (
                <span key={memberId} data-city-pin={hollow ? 'planned' : 'visited'} data-member={memberId}
                  className="flex h-4 w-4 shrink-0 items-center justify-center">
                  <span aria-hidden="true" style={hollow ? { borderColor: colour.hex } : { backgroundColor: colour.hex }}
                    className={`block h-[11px] w-[11px] rotate-45 rounded-[2px] ring-2 ring-white ${hollow ? 'border-[2.5px] bg-white' : 'shadow-[0_1px_1.5px_rgb(0_0_0/0.35)]'}`} />
                </span>
              );
            })}
          </span>
        ))}
        </div>
      </div>
      </PlacesMapZoom>
      {beside !== null || fill.legend.length > 0 || planned || open.length > 0 ? (
        <div data-legend-row="" className="mt-2 flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
          {beside !== null ? <div className="min-w-0">{beside}</div> : null}
          <div data-legends="" className="ml-auto flex flex-wrap items-center justify-end gap-x-3 gap-y-1 sm:pt-1">
            {fill.legend.length ? (
              <p data-legend="" className="text-xs text-gray-500">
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
              <p data-plan-legend="" className="inline-flex items-center gap-1 text-xs text-gray-500">
                {hollowPins ? <span aria-hidden="true" className="inline-block h-2.5 w-2.5 rounded-full border-2 border-gray-500" /> : null}
                {striped.size > 0 ? (
                  <span data-plan-swatch="" aria-hidden="true" className="inline-block h-2.5 w-2.5 rounded-sm"
                    style={{ backgroundImage: `repeating-linear-gradient(45deg, ${stripeHex} 0 1.5px, ${PLACE_MAP_LAND_FILL} 1.5px 3.5px)` }} />
                ) : null}
                Planned
              </p>
            ) : null}
            {open.length ? (
              <p data-open-park-legend="" className="inline-flex items-center gap-1 text-xs text-gray-500">
                <svg width={9} height={12} viewBox="0 0 24 33" aria-hidden="true"><path d={PIN_TREE_PATH} fill={OPEN_PARK_FILL} /></svg>
                Not visited yet
              </p>
            ) : null}
          </div>
        </div>
      ) : null}
      {far.length ? <figcaption data-far-parks="" className="mt-2 text-xs text-gray-400">Not on this map: {far.join(', ')}</figcaption> : null}
    </figure>
  );
}
