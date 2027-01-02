// Planned regions striped on the travel map (owner 2027-01-01). A country / territory (World) or US state (US) that some
// member plans and no shown member visited is filled with a stripe pattern: slate in Everyone view, the member's colour
// in focus view. A visited fill always wins; a map with no planned region is unchanged (no pattern, no attribute).
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PIN_PALETTE, type PlaceMember } from '@b8/contracts/places';
import type { TravelMapFact } from '@b8/contracts/travel';
import PlacesMap from '@/components/PlacesMap';
import { PLAN_STRIPE_HEX, plannedRegions, regionFills } from './fill';

const counts = { countries: 0, states: 0, parks: 0, cities: 0, territories: 0 } as PlaceMember['counts'];
const MEMBERS: PlaceMember[] = [
  { id: 1, displayName: 'A', pinColor: PIN_PALETTE[0].key, counts },
  { id: 2, displayName: 'B', pinColor: PIN_PALETTE[1].key, counts },
];
const fact = (memberId: number, kind: TravelMapFact['kind'], code: string, status: TravelMapFact['status']) =>
  ({ memberId, kind, code, status, itemId: 1, label: null }) as unknown as TravelMapFact;

describe('plannedRegions', () => {
  const visited = regionFills([{ memberId: 1, kind: 'country', code: 'FR', year: null }], [1, 2], 'world', null);

  it('stripes planned countries nobody visited, never a filled one', () => {
    const got = plannedRegions([
      { memberId: 1, kind: 'country', code: 'JP' },
      { memberId: 2, kind: 'country', code: 'FR' },
      { memberId: 2, kind: 'territory', code: 'GF' },
    ], [1, 2], 'world', null, visited);
    expect([...got].sort()).toEqual(['GF', 'JP']);
  });

  it('keeps to the view, the members, the catalog and the focus', () => {
    const planned = [
      { memberId: 1, kind: 'state' as const, code: 'CA' },
      { memberId: 2, kind: 'state' as const, code: 'NV' },
      { memberId: 9, kind: 'state' as const, code: 'OR' },
      { memberId: 1, kind: 'state' as const, code: 'ZZ' },
      { memberId: 1, kind: 'country' as const, code: 'JP' },
    ];
    expect([...plannedRegions(planned, [1, 2], 'us', null, new Map())].sort()).toEqual(['CA', 'NV']);
    expect([...plannedRegions(planned, [1, 2], 'us', 2, new Map())]).toEqual(['NV']);
  });
});

describe('PlacesMap planned stripes', () => {
  it('fills a planned country with the pattern and shows the striped legend swatch', () => {
    const html = renderToStaticMarkup(createElement(PlacesMap, {
      view: 'world', members: MEMBERS, visits: [], facts: [fact(1, 'country', 'JP', 'planned')],
    }));
    expect(html).toContain('data-plan-hatch=""');
    expect(html).toMatch(/data-outline="JP" d="[^"]*" data-planned=""[^>]*fill="url\(#plan-hatch-world\)"/);
    expect(html).toContain(PLAN_STRIPE_HEX);
    expect(html).toContain('data-plan-swatch=""');
  });

  it('stripes in the member colour when focused', () => {
    const html = renderToStaticMarkup(createElement(PlacesMap, {
      view: 'world', members: MEMBERS, visits: [], who: 2, facts: [fact(2, 'country', 'JP', 'planned')],
    }));
    expect(html).toContain(`fill="${PIN_PALETTE[1].hex}"`);
  });

  it('draws no pattern when nothing planned needs stripes', () => {
    const html = renderToStaticMarkup(createElement(PlacesMap, {
      view: 'world', members: MEMBERS, visits: [{ memberId: 1, kind: 'country', code: 'JP', year: null }],
      facts: [fact(1, 'country', 'JP', 'visited'), fact(2, 'country', 'JP', 'planned')],
    }));
    expect(html).not.toContain('data-plan-hatch');
    expect(html).not.toContain('data-planned');
  });
});
