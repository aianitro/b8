// TR1j — the year filter on the Travel page against a real database (plan/tasks/TR1j-travel-year-filter/SPEC.md, TY-P1
// to TY-P7): the page function is called the way Next calls it (a `searchParams` promise) and the returned element is
// rendered to a string, as `travelPage.test.ts` does. The viewer is set here (`pageViewer` reads Next's request headers,
// which exist only inside a real render). The store's `rollup` and `listTrips` are wrapped so the suite can count the
// roll-up loads (All years must not load one at all) and make either read fail once.
//
// AUTH WITHOUT `resetAuth`, through `../trips/travelTestKit.ts`, for the reason that file gives.
//
// EVERYTHING IS FABRICATED: members `ZQTV Ann`, `ZQTV Bob`, `ZQTV Cy`, items named `ZQTV ...`, dates far from today
// (2086 to 2088 upcoming, 2019 to 2021 past). The suite runs on a scratch database (the guard refuses the real name), and
// starts and ends by deleting every `trips` row, so the year select's choices are exactly the seeded ones.

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

const { rec, failing } = vi.hoisted(() => {
  const rec = { viewer: null as number | null, fail: new Set<string>(), rollups: [] as number[] };
  /** A store read that throws once when its name is in `rec.fail`, else the real one. */
  const failing = <T extends (...args: never[]) => Promise<unknown>>(name: string, real: T) =>
    ((...args: never[]) => {
      if (rec.fail.delete(name)) return Promise.reject(Object.assign(new Error('boom'), { code: '57014' }));
      return real(...args);
    }) as T;
  return { rec, failing };
});
vi.mock('@/lib/tripsStore', async (original) => {
  const real = await original<typeof import('@/lib/tripsStore')>();
  const rollup = (year: number) => {
    rec.rollups.push(year);
    return real.rollup(year);
  };
  return { ...real, listTrips: failing('list', real.listTrips), rollup: failing('rollup', rollup) };
});
vi.mock('@/lib/giftViewer', async (original) => ({
  ...(await original<typeof import('@/lib/giftViewer')>()),
  pageViewer: async () => rec.viewer,
}));
vi.mock('next/navigation', async (original) => ({
  ...(await original<typeof import('next/navigation')>()),
  useRouter: () => ({ refresh: () => {}, push: () => {} }),
  usePathname: () => '/travel',
}));

import db from '@/lib/db';
import { travelHref } from '@/lib/travel/travelPage';
import TravelPage from '@/app/travel/page';
import { conversionAuth, releaseConversionAuth, type ConversionAuth } from '../trips/travelTestKit';

let auth: ConversionAuth;
let ann: number, bob: number, cy: number;
const q = (text: string, values: unknown[] = []) => db.query(text, values);
const one = async (text: string, values: unknown[] = []) => (await q(text, values)).rows[0];

async function travel(params: Record<string, string | string[]> = {}): Promise<string> {
  rec.viewer = auth.ownerId;
  return renderToStaticMarkup(await TravelPage({ searchParams: Promise.resolve(params) }));
}
const unamp = (s: string) => s.replace(/&amp;/g, '&');
const textOf = (html: string) => unamp(html.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const rowIds = (html: string): number[] => [...html.matchAll(/data-trip-id="(\d+)"/g)].map((m) => Number(m[1]));
const count = (s: string, needle: string) => s.split(needle).length - 1;
/** The Year select's options: text, `data-href` and whether selected. Empty when no select is drawn. */
function optionsOf(html: string): { text: string; href: string; selected: boolean }[] {
  const at = html.indexOf('data-year-filter');
  if (at < 0) return [];
  const select = html.slice(at, html.indexOf('</select>', at));
  return [...select.matchAll(/<option([^>]*)>([^<]*)<\/option>/g)].map((m) => ({
    text: m[2],
    href: unamp(m[1].match(/data-href="([^"]*)"/)?.[1] ?? ''),
    selected: /\sselected=""/.test(m[1]),
  }));
}
/** Every map tag the year must not touch: outlines, pins, hollow plan pins and pin rows, in document order. */
const mapTags = (html: string) => (html.match(/<[^>]*\sdata-(?:outline|pin|plan-pin|pin-row)=[^>]*>/g) ?? []).join('\n');

/** An item named `ZQTV <name>` with its places and members, seeded raw. */
async function item(name: string, o: {
  precision: string | null; start: string | null; end?: string | null; needsConfirm?: boolean;
  places?: [string, string][]; members?: number[];
}): Promise<number> {
  const id = (await one(
    `INSERT INTO trips (name, precision, start_text, end_text, went, needs_confirm) VALUES ($1, $2, $3, $4, FALSE, $5) RETURNING id`,
    [`ZQTV ${name}`, o.precision, o.start, o.end === undefined ? o.start : o.end, o.needsConfirm ?? false])).id as number;
  for (const [kind, code] of o.places ?? []) await q('INSERT INTO trip_places (trip_id, place_kind, place_code) VALUES ($1, $2, $3)', [id, kind, code]);
  for (const m of o.members ?? []) await q('INSERT INTO trip_members (trip_id, member_id) VALUES ($1, $2)', [id, m]);
  return id;
}

let A: number, B: number, C: number, D: number, E: number, P1: number, P2: number, P3: number, P4: number;

beforeAll(async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  auth = await conversionAuth('ZQTV year');
  await q('DELETE FROM trips');
  await q(`DELETE FROM household_members WHERE display_name LIKE 'ZQTV %'`);
  const ids = (await q(`INSERT INTO household_members (display_name) VALUES ('ZQTV Ann'), ('ZQTV Bob'), ('ZQTV Cy') RETURNING id`)).rows.map((r) => r.id as number);
  [ann, bob, cy] = ids.sort((a, b) => a - b);
  A = await item('Dec-Jan', { precision: 'day', start: '2086-12-28', end: '2087-01-03', members: [ann, bob], places: [['country', 'JP']] });
  B = await item('Mid 2087', { precision: 'month', start: '2087-06', members: [cy], places: [['country', 'FR']] });
  C = await item('Year 2086', { precision: 'year', start: '2086', members: [ann] });
  D = await item('Starts next', { precision: 'day', start: '2088-01-01', members: [bob] });
  E = await item('Undated upcoming-ish', { precision: null, start: null, end: null });
  // Places on two past items (beyond the spec's seed list) so the map has filled regions and filled pins as well as hollow
  // plan pins: without a visited place, a year filter on the map's visits would change nothing TY-P5 could see.
  P1 = await item('Past 2019', { precision: 'year', start: '2019', members: [ann], places: [['country', 'IT']] });
  P2 = await item('Past Dec 31', { precision: 'day', start: '2020-12-31', members: [bob], places: [['country', 'ES']] });
  P3 = await item('Past Jan 1', { precision: 'day', start: '2021-01-01', members: [cy] });
  P4 = await item('Past undated', { precision: null, start: null, end: null, members: [ann] });
}, 60_000);
beforeEach(() => {
  rec.rollups = [];
  rec.fail.clear();
});
afterAll(async () => {
  await q('DELETE FROM trips');
  await q(`DELETE FROM household_members WHERE display_name LIKE 'ZQTV %'`);
  await releaseConversionAuth(auth);
  vi.restoreAllMocks();
});

// ─── TY-P1 ───────────────────────────────────────────────────────────────────────────────────

describe('TY-P1: All years draws and loads no roll-up', () => {
  it('has no roll-up and no rollup() call with no year', async () => {
    const html = await travel();
    expect(html).not.toContain('data-rollup');
    expect(html).not.toContain('Planned for');
    expect(rec.rollups).toEqual([]);
  });
  it('draws and loads the roll-up of a chosen year, once', async () => {
    const html = await travel({ year: '2087' });
    expect(html).toContain('data-rollup="2087"');
    expect(rec.rollups).toEqual([2087]);
  });
  it('treats an invalid, empty or repeated year as All years', async () => {
    for (const year of ['abc', '1999', '', ['2087', '2088']]) {
      rec.rollups = [];
      const html = await travel({ year });
      expect(html, String(year)).not.toContain('data-rollup');
      expect(html, String(year)).not.toContain('Planned for');
      expect(rec.rollups, String(year)).toEqual([]);
      expect(rowIds(html), String(year)).toEqual(rowIds(await travel()));
    }
  });
});

// ─── TY-P2 ───────────────────────────────────────────────────────────────────────────────────

describe('TY-P2: the Upcoming list keeps the items overlapping the year', () => {
  it('keeps A and B in 2087, in the unfiltered order, and never C, D or E', async () => {
    const all = rowIds(await travel());
    const html = await travel({ year: '2087' });
    expect(rowIds(html)).toEqual([A, B]);
    expect(rowIds(html)).toEqual(all.filter((id) => id === A || id === B));
    expect(html).not.toContain('Date unknown');
  });
  it('keeps A and C in 2086, and D alone in 2088', async () => {
    const all = rowIds(await travel());
    const in2086 = rowIds(await travel({ year: '2086' }));
    expect(new Set(in2086)).toEqual(new Set([A, C]));
    expect(in2086).toEqual(all.filter((id) => id === A || id === C));
    expect(rowIds(await travel({ year: '2088' }))).toEqual([D]);
  });
  it('never lists the undated E on Upcoming (A0: an undated item is Past)', async () => {
    for (const year of [undefined, '2086', '2087', '2088']) {
      expect(rowIds(await travel(year === undefined ? {} : { year }))).not.toContain(E);
    }
  });
  it('lists a pending past-dated item on Upcoming in its own year only', async () => {
    const pending = await item('Pending', { precision: 'month', start: '2024-03', needsConfirm: true });
    try {
      expect(rowIds(await travel())).toContain(pending);
      expect(rowIds(await travel({ year: '2024' }))).toEqual([pending]);
      expect(rowIds(await travel({ year: '2025' }))).not.toContain(pending);
    } finally {
      await q('DELETE FROM trips WHERE id = $1', [pending]);
    }
  });
});

// ─── TY-P3 ───────────────────────────────────────────────────────────────────────────────────

describe('TY-P3: the Past list keeps the year boundaries and hides the undated', () => {
  it('keeps P2 alone in 2020, P3 alone in 2021 and P1 alone in 2019', async () => {
    expect(rowIds(await travel({ tab: 'past', year: '2020' }))).toEqual([P2]);
    expect(rowIds(await travel({ tab: 'past', year: '2021' }))).toEqual([P3]);
    expect(rowIds(await travel({ tab: 'past', year: '2019' }))).toEqual([P1]);
  });
  it('lists every dated row, then one Date unknown heading over the undated, under All years', async () => {
    const html = await travel({ tab: 'past' });
    expect(rowIds(html)).toEqual([P3, P2, P1, P4, E]);
    expect(count(html, 'id="undated-heading"')).toBe(1);
    expect(html.indexOf('id="undated-heading"')).toBeGreaterThan(html.indexOf(`data-trip-id="${P1}"`));
    expect(html.indexOf('id="undated-heading"')).toBeLessThan(html.indexOf(`data-trip-id="${P4}"`));
  });
  it('shows no Date unknown heading and no undated row under a year', async () => {
    const html = await travel({ tab: 'past', year: '2019' });
    expect(html).not.toContain('Date unknown');
    expect(rowIds(html)).not.toContain(P4);
    expect(rowIds(html)).not.toContain(E);
  });
});

// ─── TY-P4 ───────────────────────────────────────────────────────────────────────────────────

describe('TY-P4: the Year select offers the open tab\'s years', () => {
  it('offers 2088, 2087, 2086 on Upcoming with All selected, and no past year', async () => {
    const opts = optionsOf(await travel());
    expect(opts.map((o) => o.text)).toEqual(['All years', '2088', '2087', '2086']);
    expect(opts.filter((o) => o.selected).map((o) => o.text)).toEqual(['All years']);
  });
  it('offers 2021, 2020, 2019 on Past', async () => {
    expect(optionsOf(await travel({ tab: 'past' })).map((o) => o.text)).toEqual(['All years', '2021', '2020', '2019']);
  });
  it('offers and selects a chosen year with nothing in it', async () => {
    const opts = optionsOf(await travel({ year: '2050' }));
    expect(opts.map((o) => o.text)).toEqual(['All years', '2088', '2087', '2086', '2050']);
    expect(opts.filter((o) => o.selected).map((o) => o.text)).toEqual(['2050']);
  });
  it('offers only the focused person\'s years', async () => {
    expect(optionsOf(await travel({ who: String(cy) })).map((o) => o.text)).toEqual(['All years', '2087']);
    expect(optionsOf(await travel({ who: String(cy), year: '2050' })).map((o) => o.text)).toEqual(['All years', '2087', '2050']);
  });
  it('gives every option the request\'s tab, map and who, and its own year', async () => {
    const opts = optionsOf(await travel({ tab: 'past', map: 'us', who: String(bob) }));
    expect(opts.map((o) => o.text)).toEqual(['All years', '2020']);
    expect(opts[0].href).toBe(`/travel?map=us&tab=past&who=${bob}`);
    expect(opts.map((o) => o.href)).toEqual([null, 2020].map((year) => travelHref({ map: 'us', tab: 'past', year, who: bob })));
    const plain = optionsOf(await travel({ year: '2087' }));
    expect(plain.map((o) => o.href)).toEqual([null, 2088, 2087, 2086].map((year) => travelHref({ map: 'world', tab: 'upcoming', year, who: null })));
  });
});

// ─── TY-P5 ───────────────────────────────────────────────────────────────────────────────────

describe('TY-P5: the map ignores the year', () => {
  it('draws byte-identical outlines and pins whatever the year', async () => {
    const base = mapTags(await travel());
    expect(base).not.toBe('');
    expect(base).toContain(`data-member="${ann}" data-kind="country" data-code="JP"`);
    expect(base).toMatch(/data-pin="" data-member="\d+" data-kind="country" data-code="IT"/);
    expect(base).toMatch(/data-outline="IT"[^>]*data-fill-step="[1-9]/);
    for (const params of [{ year: '2087' }, { year: '2019' }, { year: '2090' }]) expect(mapTags(await travel(params)), JSON.stringify(params)).toBe(base);
    expect(mapTags(await travel({ tab: 'past', year: '2020' }))).toBe(mapTags(await travel({ tab: 'past' })));
    const focused = mapTags(await travel({ who: String(ann) }));
    expect(focused).toContain(`data-member="${ann}" data-kind="country" data-code="JP"`);
    expect(mapTags(await travel({ who: String(ann), year: '2086' }))).toBe(focused);
  });
});

// ─── TY-P6 ───────────────────────────────────────────────────────────────────────────────────

describe('TY-P6: who and year compose; the roll-up ignores who', () => {
  it('ANDs the two filters', async () => {
    expect(rowIds(await travel({ year: '2087', who: String(cy) }))).toEqual([B]);
    expect(rowIds(await travel({ year: '2087', who: String(ann) }))).toEqual([A]);
    expect(new Set(rowIds(await travel({ who: String(ann) })))).toEqual(new Set([A, C]));
  });
  it('shows the memberless E only for Everyone with All years (on Past)', async () => {
    expect(rowIds(await travel({ tab: 'past' }))).toContain(E);
    expect(rowIds(await travel({ tab: 'past', who: String(ann) }))).not.toContain(E);
    expect(rowIds(await travel({ tab: 'past', year: '2020' }))).not.toContain(E);
  });
  it('says the empty sentence for Cy in 2088 and still draws the household roll-up', async () => {
    const html = await travel({ year: '2088', who: String(cy) });
    expect(textOf(html)).toContain('No upcoming items in 2088.');
    expect(rowIds(html)).toEqual([]);
    expect(html).toContain('data-rollup="2088"');
    const roll = (h: string) => h.slice(h.indexOf('data-rollup="2088"'), h.indexOf('</section>', h.indexOf('data-rollup="2088"')));
    const everyone = await travel({ year: '2088' });
    expect(textOf(roll(html)).replace(/who=\d+/g, '')).toBe(textOf(roll(everyone)));
  });
});

// ─── TY-P7 ───────────────────────────────────────────────────────────────────────────────────

describe('TY-P7: an empty year is not a failed load', () => {
  it('says the one sentence for an empty year, with the year in the select', async () => {
    const html = await travel({ year: '2090' });
    expect(rowIds(html)).toEqual([]);
    expect(count(html, 'No upcoming items in 2090.')).toBe(1);
    expect(html).not.toContain('data-items=');
    expect(html).not.toContain('Nothing upcoming');
    expect(optionsOf(html).map((o) => o.text)).toContain('2090');
  });
  it('says the red sentence, no empty sentence and no select when the list fails', async () => {
    rec.fail.add('list');
    const html = await travel({ year: '2087' });
    expect(html).toContain('data-list-error=""');
    expect(html).not.toContain('No upcoming items in 2087.');
    expect(html).not.toContain('data-year-filter');
    expect(html).toContain('data-header="tabs"');
  });
  it('draws no roll-up and no error when the roll-up fails, and still lists', async () => {
    rec.fail.add('rollup');
    const html = await travel({ year: '2087' });
    expect(html).not.toContain('data-rollup');
    expect(html).not.toContain('data-list-error');
    expect(html).not.toContain('could not be loaded');
    expect(rowIds(html)).toEqual([A, B]);
  });
});
