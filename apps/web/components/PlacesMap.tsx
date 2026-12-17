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
// A pin is a circle (a country or a state) or a square (a park), filled with the member's palette
// colour, ringed in white so it reads over land, and carrying the member's initial, so colour is
// never the only cue (S7). Palette hexes come from the contracts module, never from here.
//
// The map is one image to assistive technology (`role="img"` on the box holding both layers), named
// with the view and every member's count; the lists below it are its text equivalent (S14).
//
// FILLS (PL1a). Each outline is painted from `mapFill` (`lib/places/fill.ts`), which does all the
// counting. In Everyone view a visited region takes its ramp step's slate class and has no `fill`
// attribute, so the class alone decides its colour (a `fill` left beside it would be overruled by the
// CSS anyway and only hide a missing class). In focus view the focused member's regions take their
// palette hex and everything else stays land grey; only that member's pins are drawn, and the far
// parks note lists only their parks. Every outline keeps the white stroke, so a filled region is
// still separated from its neighbours. The legend sits under the map, inside the figure, and only in
// Everyone view when something on this map is filled.

import { Fragment } from 'react';
import { PIN_PALETTE, PLACE_MAP_LAND_FILL, PLACE_MAP_PAGE_BACKGROUND, pinInitial, type PlaceMember, type PlaceVisit } from '@b8/contracts/places';
import type { PlaceMapView } from '@b8/contracts/places';
import { mapWorld } from '@/lib/places/mapWorld';
import { mapUs } from '@/lib/places/mapUs';
import { farParksVisited, layoutPins, rowPosition } from '@/lib/places/pins';
import { FILL_RAMP, LEGEND_PREFIX, mapFill } from '@/lib/places/fill';

export default function PlacesMap({ view, members, visits, who = null }: { view: PlaceMapView; members: PlaceMember[]; visits: PlaceVisit[]; who?: number | null }) {
  const geo = view === 'us' ? mapUs : mapWorld;
  const fill = mapFill(view, members, visits, who);
  const rows = layoutPins(geo, fill.shown);
  const byId = new Map(members.map((m) => [m.id, m]));
  const far = view === 'us' ? farParksVisited(fill.shown) : [];
  const focused = who === null ? undefined : byId.get(who);
  const focusHex = (PIN_PALETTE.find((c) => c.key === focused?.pinColor) ?? PIN_PALETTE[0]).hex;
  return (
    <figure className="mb-4">
      <div data-map={view} role="img" aria-label={fill.label} data-who={who === null ? 'all' : String(who)}
        className="relative overflow-hidden rounded-xl border border-gray-200">
        <svg viewBox={geo.viewBox} aria-hidden="true" className="block h-auto w-full">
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
            className="absolute flex -translate-x-1/2 -translate-y-1/2 gap-1.5">
            {row.pins.map(({ memberId }) => {
              const member = byId.get(memberId);
              if (!member) return null;
              const colour = PIN_PALETTE.find((c) => c.key === member.pinColor) ?? PIN_PALETTE[0];
              return (
                <span key={memberId} data-pin="" data-member={memberId} data-kind={row.kind} data-code={row.code} data-fill={colour.hex}
                  style={{ backgroundColor: colour.hex, color: colour.ink }}
                  className={`flex h-4 w-4 shrink-0 items-center justify-center text-[10px] font-semibold leading-none ring-2 ring-white ${row.shape === 'square' ? 'rounded-[3px]' : 'rounded-full'}`}>
                  {pinInitial(member.displayName)}
                </span>
              );
            })}
          </span>
        ))}
      </div>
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
      {far.length ? <figcaption data-far-parks="" className="mt-2 text-xs text-gray-400">Not on this map: {far.join(', ')}</figcaption> : null}
    </figure>
  );
}
