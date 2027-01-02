// TR1ae — the first-time-place marks on the two Travel pages against a real database (plan/tasks/TR1ae-new-place-detection/
// SPEC.md, NP-P1 to NP-P6). Modelled on `travelYear.test.ts`: the page functions are called the way Next calls them (a
// `searchParams` or `params` promise) and the returned element is rendered to a string. The viewer is set here (`pageViewer`
// reads Next's request headers, which exist only inside a real render). The store's `listTrips` is wrapped so the suite can
// record which tabs a render read and make one tab's read fail once.
//
// `next/headers` IS STUBBED. Since TR1x/TR1ab the /travel page reads its remembered map, year and order from `cookies()`,
// which throws outside a Next request scope; here the jar is empty, so the URL alone decides (the page's own rule for a
// browser that never chose). `TripItemAddControl` is wrapped only to record the `history` prop the page hands it: the Add
// form is closed in a static render, so its props are not in the markup.
//
// AUTH WITHOUT `resetAuth`, through `../trips/travelTestKit.ts`, for the reason that file gives.
//
// EVERYTHING IS FABRICATED: members `ZQNP Ann`, `ZQNP Bob`, `ZQNP Cy`, items `ZQNP A` to `ZQNP E`, a town `Zqtown`, catalog
// codes picked for the fixture, dates far from today (A and B are marked "We already went", so they are Past although dated
// in the future). The suite runs on a scratch database (the guard refuses the real name), and starts and ends by deleting
// every `trips` row.
//
// THE SEED AND ITS ANSWER, member by member (SPEC "The seed"; R3 only Past items clear, R4 undated is earliest, ties keep):
//   A  Past, 2084 (year)         Ann            NZ              NZ: new for Ann                     -> New: 1 country
//   B  Past, 2086-05 (month)     Ann, Bob       NZ, WY          NZ: Ann cleared by A, new for Bob;  -> New: 1 country, 1 state
//                                                              WY: new for Ann and Bob
//   C  Past, undated             Cy             IS              undated: nothing                    -> (none)
//   D  Upcoming, 2087-03-10      Ann, Bob, Cy   NZ, IS, PF,     NZ: Ann (A, B) and Bob (B) cleared, -> New: 3 countries, 1 state
//                                               city in VT      new for Cy; IS: Cy cleared by C,
//                                                              new for Ann, Bob; PF: all; VT: all
//   E  Upcoming, 2088-01-15      Bob            PF              PF: D is Upcoming, so new for Bob   -> New: 1 country

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { isPlaceInCatalog } from '@b8/contracts/places';

const { rec, failing } = vi.hoisted(() => {
  const rec = { viewer: null as number | null, fail: new Set<string>(), lists: [] as string[], addHistory: undefined as unknown };
  /** `listTrips` recording its tab, and throwing once when `list:<tab>` is in `rec.fail`. */
  const failing = <T extends (viewer: unknown, tab: string) => Promise<unknown>>(real: T) =>
    ((viewer: unknown, tab: string) => {
      rec.lists.push(tab);
      if (rec.fail.delete(`list:${tab}`)) return Promise.reject(Object.assign(new Error('boom'), { code: '57014' }));
      return real(viewer, tab);
    }) as T;
  return { rec, failing };
});
vi.mock('@/lib/tripsStore', async (original) => {
  const real = await original<typeof import('@/lib/tripsStore')>();
  return { ...real, listTrips: failing(real.listTrips as (viewer: unknown, tab: string) => Promise<unknown>) };
});
vi.mock('@/lib/giftViewer', async (original) => ({
  ...(await original<typeof import('@/lib/giftViewer')>()),
  pageViewer: async () => rec.viewer,
}));
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: () => undefined, getAll: () => [], has: () => false }),
  headers: async () => new Headers(),
}));
vi.mock('next/navigation', async (original) => ({
  ...(await original<typeof import('next/navigation')>()),
  useRouter: () => ({ refresh: () => {}, push: () => {} }),
  usePathname: () => '/travel',
}));
vi.mock('@/components/TripItemAddControl', async (original) => {
  const real = await original<typeof import('@/components/TripItemAddControl')>();
  const Recorded = (props: Parameters<typeof real.default>[0]) => {
    rec.addHistory = props.history;
    return real.default(props);
  };
  return { ...real, default: Recorded };
});

import db from '@/lib/db';
import TravelPage from '@/app/travel/page';
import TravelItemPage from '@/app/travel/[id]/page';
import { conversionAuth, releaseConversionAuth, type ConversionAuth } from '../trips/travelTestKit';

let auth: ConversionAuth;
let ann: number, bob: number, cy: number;
const q = (text: string, values: unknown[] = []) => db.query(text, values);
const one = async (text: string, values: unknown[] = []) => (await q(text, values)).rows[0];

async function travel(params: Record<string, string> = {}): Promise<string> {
  rec.viewer = auth.ownerId;
  return renderToStaticMarkup(await TravelPage({ searchParams: Promise.resolve(params) }));
}
async function itemPage(id: number): Promise<string> {
  rec.viewer = auth.ownerId;
  return renderToStaticMarkup(await TravelItemPage({ params: Promise.resolve({ id: String(id) }) }));
}
const unamp = (s: string) => s.replace(/&amp;/g, '&');
const textOf = (html: string) => unamp(html.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const rowIds = (html: string): number[] => [...html.matchAll(/data-trip-id="(\d+)"/g)].map((m) => Number(m[1]));
const rowOf = (html: string, id: number) => {
  const at = html.indexOf(`data-trip-id="${id}"`);
  return at < 0 ? '' : html.slice(at, html.indexOf('</li>', at));
};
/** Every mark as `identity | text`, in document order. */
const marks = (html: string) => [...html.matchAll(/<span data-new-place="([^"]*)"[^>]*>([^<]*)<\/span>/g)].map((m) => `${m[1]} | ${m[2]}`);
/** A list row's chips (owner 2027-01-01: chips replace the summary line), sorted so the place order does not matter. */
const chipsOf = (html: string, id: number): string[] => marks(rowOf(html, id)).sort();

/** An item named `ZQNP <name>` with its places, one city and members, seeded raw. */
async function item(name: string, o: {
  precision: string | null; start: string | null; went?: boolean; places?: [string, string][]; city?: [string, string, string]; members?: number[];
}): Promise<number> {
  const id = (await one(
    `INSERT INTO trips (name, precision, start_text, end_text, went, needs_confirm) VALUES ($1, $2, $3, $3, $4, FALSE) RETURNING id`,
    [`ZQNP ${name}`, o.precision, o.start, o.went ?? false])).id as number;
  for (const [kind, code] of o.places ?? []) await q('INSERT INTO trip_places (trip_id, place_kind, place_code) VALUES ($1, $2, $3)', [id, kind, code]);
  if (o.city) {
    const [cityName, parentKind, code] = o.city;
    await q(`INSERT INTO trip_places (trip_id, place_kind, place_code, place_name, parent_kind, geo_source) VALUES ($1, 'city', $2, $3, $4, 'unresolved')`, [id, code, cityName, parentKind]);
  }
  for (const m of o.members ?? []) await q('INSERT INTO trip_members (trip_id, member_id) VALUES ($1, $2)', [id, m]);
  return id;
}

let A: number, B: number, C: number, D: number, E: number;

beforeAll(async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  auth = await conversionAuth('ZQNP new places');
  await q('DELETE FROM trips');
  await q(`DELETE FROM household_members WHERE display_name LIKE 'ZQNP %'`);
  const ids = (await q(`INSERT INTO household_members (display_name) VALUES ('ZQNP Ann'), ('ZQNP Bob'), ('ZQNP Cy') RETURNING id`)).rows.map((r) => r.id as number);
  [ann, bob, cy] = ids.sort((a, b) => a - b);
  A = await item('A', { precision: 'year', start: '2084', went: true, members: [ann], places: [['country', 'NZ']] });
  B = await item('B', { precision: 'month', start: '2086-05', went: true, members: [ann, bob], places: [['country', 'NZ'], ['state', 'WY']] });
  C = await item('C', { precision: null, start: null, members: [cy], places: [['country', 'IS']] });
  D = await item('D', {
    precision: 'day', start: '2087-03-10', members: [ann, bob, cy],
    places: [['country', 'NZ'], ['country', 'IS'], ['territory', 'PF']], city: ['Zqtown', 'state', 'VT'],
  });
  E = await item('E', { precision: 'day', start: '2088-01-15', members: [bob], places: [['territory', 'PF']] });
}, 60_000);
beforeEach(() => {
  rec.fail.clear();
  rec.lists = [];
  rec.addHistory = undefined;
});
afterAll(async () => {
  await q('DELETE FROM trips');
  await q(`DELETE FROM household_members WHERE display_name LIKE 'ZQNP %'`);
  await releaseConversionAuth(auth);
  vi.restoreAllMocks();
});

const NP_P1 = (): [number, string[]][] => [
  [A, ['country:NZ | New']],
  [B, ['country:NZ | New', 'state:WY | New']],
  [C, []],
  [D, ['country:IS | New', 'country:NZ | New', 'state:VT | New state', 'territory:PF | New']],
  [E, ['territory:PF | New']],
];

describe('the seed', () => {
  it('uses catalog codes only, and seats A and B on Past, D and E on Upcoming', async () => {
    for (const [kind, code] of [['country', 'NZ'], ['country', 'IS'], ['territory', 'PF'], ['state', 'WY'], ['state', 'VT']]) {
      expect(isPlaceInCatalog(kind, code), `${kind}:${code}`).toBe(true);
    }
    const html = await travel({ tab: 'past' });
    expect(rowIds(html).sort((a, b) => a - b)).toEqual([A, B, C].sort((a, b) => a - b));
  });
});

// ─── NP-P1 ───────────────────────────────────────────────────────────────────────────────────

describe('NP-P1: the /travel row chips (All years, All tab)', () => {
  it('equal the hand-derived ones row by row', async () => {
    const html = await travel({ tab: 'all' });
    expect(rowIds(html).sort((a, b) => a - b)).toEqual([A, B, C, D, E].sort((a, b) => a - b));
    for (const [id, want] of NP_P1()) expect(chipsOf(html, id), `item ${id}`).toEqual(want);
  });
  it('draws no summary line, and nothing new on the undated row', async () => {
    const html = await travel({ tab: 'all' });
    expect(html).not.toContain('data-new-summary');
    expect(textOf(rowOf(html, C))).not.toContain('New');
  });
  it('hands the Add control the slim history of all five items', async () => {
    await travel({ tab: 'all' });
    const h = rec.addHistory as { id: number }[];
    expect(Array.isArray(h)).toBe(true);
    expect(h.map((t) => t.id).sort((a, b) => a - b)).toEqual([A, B, C, D, E].sort((a, b) => a - b));
    expect(JSON.stringify(h)).not.toMatch(/ZQNP|Zqtown|periodLabel|estimate/);
  });
});

// ─── NP-P2 ───────────────────────────────────────────────────────────────────────────────────

describe('NP-P2: the history is not the view', () => {
  it('year=2087 lists only D, and D keeps its chips (A and B still count)', async () => {
    const html = await travel({ year: '2087' });
    expect(rowIds(html)).toEqual([D]);
    expect(chipsOf(html, D)).toEqual(new Map(NP_P1()).get(D));
  });
  it("who=Bob lists B, D and E with the household's chips", async () => {
    const html = await travel({ who: String(bob), tab: 'all' });
    expect(rowIds(html).sort((a, b) => a - b)).toEqual([B, D, E].sort((a, b) => a - b));
    const want = new Map(NP_P1());
    for (const id of [B, D, E]) expect(chipsOf(html, id), `item ${id}`).toEqual(want.get(id));
  });
  it('an item whose only place was cleared by a 2086 visit stays unmarked under year=2087 (the filter would drop that visit)', async () => {
    // A sixth item, seeded for this check alone and removed after it, so the shared seed above is unchanged: F is Upcoming
    // in 2087 with Ann and Bob and holds only WY, which B (Past, 2086) already gave them both. Computed on the whole list it
    // has nothing new; computed on the 2087 rows alone (B hidden) WY would read as new.
    const F = await item('F', { precision: 'month', start: '2087-06', members: [ann, bob], places: [['state', 'WY']] });
    try {
      const html = await travel({ year: '2087' });
      expect(rowIds(html).sort((a, b) => a - b)).toEqual([D, F].sort((a, b) => a - b));
      expect(chipsOf(html, F)).toEqual([]);
      expect(chipsOf(html, D)).toEqual(new Map(NP_P1()).get(D));
    } finally {
      await q('DELETE FROM trips WHERE id = $1', [F]);
    }
  });
  it('tab=past gives A, B and C the same strings', async () => {
    const html = await travel({ tab: 'past' });
    const want = new Map(NP_P1());
    for (const id of [A, B, C]) expect(chipsOf(html, id), `item ${id}`).toEqual(want.get(id));
  });
});

// ─── NP-P3 ───────────────────────────────────────────────────────────────────────────────────

describe('NP-P3: a failed list draws no summary and hands no history', () => {
  it('shows the list error, no summary, no mark, and the Add control gets null', async () => {
    rec.fail.add('list:upcoming');
    const html = await travel({ tab: 'all' });
    expect(html).toContain('data-list-error');
    expect(html).not.toContain('data-new-summary');
    expect(html).not.toContain('data-new-place');
    expect(rec.addHistory).toBeNull();
  });
});

// ─── NP-P4 ───────────────────────────────────────────────────────────────────────────────────

describe('NP-P4: the item page of D', () => {
  // Owner 2027-01-02: the city line holding VT carries no "New state"; the regions strip above the Places box marks VT.
  it('draws exactly the four marks, on the right lines, with two list reads', async () => {
    const html = await itemPage(D);
    expect(marks(html)).toEqual([
      'state:VT | New',
      'country:IS | New for ZQNP Ann, ZQNP Bob',
      'country:NZ | New for ZQNP Cy',
      'territory:PF | New',
    ]);
    const lines = [...html.matchAll(/<li [^>]*data-item-(?:place|city)="[^"]*"[^>]*>([\s\S]*?)<\/li>/g)].map((m) => m[0]);
    expect(lines).toHaveLength(4);
    expect(lines[3]).toContain('data-item-city="unresolved"');
    expect(lines[3]).not.toContain('data-new-place');
    expect(rec.lists).toEqual(['upcoming', 'past']);
  });
});

// ─── NP-P5 ───────────────────────────────────────────────────────────────────────────────────

describe('NP-P5: a failed history read on the item page draws no mark and says nothing', () => {
  for (const tab of ['upcoming', 'past']) {
    it(`with the ${tab} read failing once`, async () => {
      rec.fail.add(`list:${tab}`);
      const html = await itemPage(D);
      expect(html).toContain('ZQNP D');
      expect(html).not.toContain('data-new-place');
      expect(textOf(html)).not.toMatch(/could not|history|failed/i);
      expect(rec.fail.size).toBe(0);
    });
  }
});

// ─── NP-P6 ───────────────────────────────────────────────────────────────────────────────────

describe('NP-P6: undated and first items, and no drift', () => {
  it('C (undated) has no mark; A has one, country:NZ New', async () => {
    expect(marks(await itemPage(C))).toEqual([]);
    expect(marks(await itemPage(A))).toEqual(['country:NZ | New']);
  });
  it('an item with no new place renders the same bytes with and without the history', async () => {
    const withHistory = await itemPage(C);
    rec.fail.add('list:past');
    const withoutHistory = await itemPage(C);
    expect(withoutHistory).toBe(withHistory);
  });
});
