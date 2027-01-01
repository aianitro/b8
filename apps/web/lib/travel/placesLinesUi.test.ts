// TR1ah (owner 2026-12-31, tweak lane): a /travel list row shows its places as up to four lines (countries, states,
// cities, national parks), each comma-joined, and leaves an empty line out. Fabricated places only.

import { describe, expect, it } from 'vitest';
import { placesLines } from '@/components/TripItemsList';

const flag = (cc: string) => String.fromCodePoint(...[...cc].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));

describe('TR1ah: places on a list row as four lines', () => {
  it('orders countries (territories with them), states, cities, parks', () => {
    const lines = placesLines({
      places: [
        { kind: 'park', code: 'yose' },
        { kind: 'state', code: 'CA' },
        { kind: 'country', code: 'US' },
        { kind: 'territory', code: 'CW' },
        { kind: 'state', code: 'NV' },
      ],
      cities: [{ name: 'Zqtown', parentKind: 'state', code: 'CA', source: 'unresolved', onList: true }],
    });
    expect(lines).toHaveLength(4);
    expect(lines[0]).toBe(`${flag('US')} United States, ${flag('CW')} Curaçao`);
    expect(lines[1]).toBe('California, Nevada');
    expect(lines[2]).toBe(`${flag('US')} Zqtown, CA`);
    expect(lines[3]).toMatch(/^Yosemite.* NP$/);
  });

  it('leaves empty lines out', () => {
    expect(placesLines({ places: [{ kind: 'state', code: 'CA' }] })).toEqual(['California']);
    expect(placesLines({ places: [], cities: [] })).toEqual([]);
  });
});
