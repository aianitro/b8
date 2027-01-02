// TV1b — the Travel pages against a real database (plan/tasks/TV1-travel-unify/SPEC-TV1b.md, TB-P1 to TB-P13): the page
// functions are called the way Next calls them (`searchParams` and `params` promises) and the returned element is rendered
// to a string, in the pattern of `../loyalty/loyaltyBalances.test.ts`. The viewer is set here (`pageViewer` reads Next's
// request headers, which exist only inside a real render), and every write goes through the real route handlers the UI
// calls, with bodies produced by the UI's own pure builders.
//
// AUTH WITHOUT `resetAuth`, through `../trips/travelTestKit.ts`: its TRUNCATE cascades into household_members, which this
// suite seeds. The owner is the viewer (a gift's recipient); the kit's second users row is the giver.
//
// EVERYTHING IS FABRICATED: members `ZQTV Ann`, `ZQTV Bob`, `ZQTV Cy`, items named `ZQTV ...`, small figures. Every case
// seeds what it asserts on and the suite removes its own rows, in foreign-key order. Dates are literals far from today
// (2099 upcoming, 2020 and earlier past) or come from SQL `CURRENT_DATE`; nothing reads a JS clock.

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextRequest } from 'next/server';

const { rec, failing } = vi.hoisted(() => {
  const rec = { viewer: null as number | null, fail: new Set<string>() };
  /** A store read that throws once when its name is in `rec.fail`, else the real one. */
  const failing = <T extends (...args: never[]) => Promise<unknown>>(name: string, real: T) =>
    ((...args: never[]) => {
      if (rec.fail.delete(name)) return Promise.reject(Object.assign(new Error('boom'), { code: '57014' }));
      return real(...args);
    }) as T;
  return { rec, failing };
});
vi.mock('@/lib/fareWatchStore', async (original) => {
  const real = await original<typeof import('@/lib/fareWatchStore')>();
  return { ...real, loadTripFareSummary: failing('fare', real.loadTripFareSummary), loadFareSettings: failing('settings', real.loadFareSettings) };
});
vi.mock('@/lib/travelStore', async (original) => {
  const real = await original<typeof import('@/lib/travelStore')>();
  return { ...real, loadTravelPageMap: failing('map', real.loadTravelPageMap) };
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
import { loadTravelPageMap } from '@/lib/travelStore';
import { formatFarePrice, planFareSearches } from '@b8/contracts/fares';
import type { TripDetail } from '@b8/contracts/trips';
import { YES_BODY, createItemBody, editItemBody, formValueOf } from '@/lib/travel/travelPage';
import { travelHollowPins, travelMembers, travelPinTips, travelVisits } from '@/lib/travel/travelMap';
import { layoutPlanPins } from '@/lib/places/planPins';
import { mapWorld } from '@/lib/places/mapWorld';
import TravelPage from '@/app/travel/page';
import TravelItemPage from '@/app/travel/[id]/page';
import { ORIGIN } from '../auth/secondUserTestKit';
import { conversionAuth, releaseConversionAuth, type ConversionAuth } from '../trips/travelTestKit';
import * as tripsRoute from '../trips/route';
import * as tripRoute from '../trips/[id]/route';
import * as memberRoute from '../places/members/[id]/route';

let auth: ConversionAuth;
let ann: number, bob: number, cy: number;
const q = (text: string, values: unknown[] = []) => db.query(text, values);
const one = async (text: string, values: unknown[] = []) => (await q(text, values)).rows[0];
const ACCT = 'zqtvpage_acct';

// ─── Requests through the real routes ─────────────────────────────────────────────────────────

type Handler = (req: NextRequest, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;
async function call(handler: unknown, method: string, path: string, params: Record<string, string> = {}, body?: unknown): Promise<{ status: number; body: { data?: unknown; error?: { message: string } } }> {
  const req = new NextRequest(`${ORIGIN}${path}`, {
    method,
    headers: { host: 'localhost:3000', 'content-type': 'application/json', authorization: `Bearer ${auth.full.bearer}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  } as ConstructorParameters<typeof NextRequest>[1]);
  const r = await (handler as Handler)(req, { params: Promise.resolve(params) });
  return { status: r.status, body: JSON.parse(await r.text()) };
}
const patch = (id: number, body: unknown) => call(tripRoute.PATCH, 'PATCH', `/api/v1/trips/${id}`, { id: String(id) }, body);
const remove = (id: number) => call(tripRoute.DELETE, 'DELETE', `/api/v1/trips/${id}`, { id: String(id) });
const create = (body: unknown) => call(tripsRoute.POST, 'POST', '/api/v1/trips', {}, body);
const detail = async (id: number): Promise<TripDetail> => {
  const r = await call(tripRoute.GET, 'GET', `/api/v1/trips/${id}`, { id: String(id) });
  expect(r.status).toBe(200);
  return r.body.data as TripDetail;
};

// ─── Rendering the pages ──────────────────────────────────────────────────────────────────────

async function travel(params: Record<string, string | string[]> = {}, viewer: number | null = auth.ownerId): Promise<string> {
  rec.viewer = viewer;
  return renderToStaticMarkup(await TravelPage({ searchParams: Promise.resolve(params) }));
}
async function itemPage(id: string | number, viewer: number | null = auth.ownerId): Promise<string> {
  rec.viewer = viewer;
  return renderToStaticMarkup(await TravelItemPage({ params: Promise.resolve({ id: String(id) }) }));
}
/** The digest of what a page threw (Next's notFound and redirect are thrown errors), or null when it rendered. */
async function thrown(run: () => Promise<unknown>): Promise<string | null> {
  try { await run(); return null; } catch (e) { return String((e as { digest?: string }).digest ?? (e as Error).message); }
}
const rowOf = (html: string, id: number): string => {
  const at = html.indexOf(`data-trip-id="${id}"`);
  return at < 0 ? '' : html.slice(at, html.indexOf('</li>', at));
};
const rowIds = (html: string): number[] => [...html.matchAll(/data-trip-id="(\d+)"/g)].map((m) => Number(m[1]));
const count = (s: string, needle: string) => s.split(needle).length - 1;
const textOf = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

// ─── Seeding ──────────────────────────────────────────────────────────────────────────────────

/** An item named `ZQTV <name>` with its places and members, seeded raw. */
async function item(name: string, o: {
  precision?: string | null; start?: string | null; end?: string | null; went?: boolean; needsConfirm?: boolean;
  places?: [string, string, string?][]; members?: number[]; budget?: string;
} = {}): Promise<number> {
  const precision = o.precision === undefined ? 'day' : o.precision;
  const start = o.start === undefined ? '2099-05-01' : o.start;
  const id = (await one(
    `INSERT INTO trips (name, precision, start_text, end_text, went, needs_confirm, budget) VALUES ($1, $2, $3, $4, $5, $6, $7::numeric) RETURNING id`,
    [`ZQTV ${name}`, precision, start, o.end === undefined ? start : o.end, o.went ?? false, o.needsConfirm ?? false, o.budget ?? null])).id as number;
  for (const [kind, code, placeName] of o.places ?? []) {
    await q('INSERT INTO trip_places (trip_id, place_kind, place_code, place_name) VALUES ($1, $2, $3, $4)', [id, kind, code, placeName ?? null]);
  }
  for (const m of o.members ?? []) await q('INSERT INTO trip_members (trip_id, member_id) VALUES ($1, $2)', [id, m]);
  return id;
}
const undated = (name: string, o: Parameters<typeof item>[1] = {}) => item(name, { ...o, precision: null, start: null, end: null });
const line = (tripId: number, estimate: string) =>
  q(`INSERT INTO trip_lines (trip_id, kind, label, estimate) VALUES ($1, 'hotel', 'ZQTV line', $2::numeric)`, [tripId, estimate]);
let seq = 0;
async function charge(tripId: number, amount: string, token = 'ZQTVPLAIN'): Promise<number> {
  const id = (await one(
    `INSERT INTO transactions (plaid_transaction_id, account_id, date, amount, name, merchant_name, mapped_category)
     VALUES ($1, $2, DATE '2099-04-02', $3::numeric, $4, $5, 'Travel') RETURNING id`,
    [`zqtvpage-${++seq}`, ACCT, amount, `${token} POS`, `${token} Goods`])).id as number;
  await q('INSERT INTO trip_charges (trip_id, line_id, transaction_id) VALUES ($1, NULL, $2)', [tripId, id]);
  return id;
}
async function giftHold(rows: number[]): Promise<void> {
  const g = (await one(
    `INSERT INTO gifts (giver_user_id, recipient_user_id, merchant, window_start, window_end, reveal_date, state)
     VALUES ($1, $2, 'ZQTVPAGEGIFT', CURRENT_DATE - 10, CURRENT_DATE - 9, DATE '2099-12-31', 'matched') RETURNING id`,
    [auth.giverId, auth.ownerId])).id;
  for (const r of rows) await q('INSERT INTO gift_transactions (transaction_id, gift_id, prior_mapped_category, prior_rule_applied) VALUES ($1, $2, NULL, FALSE)', [r, g]);
}

async function clearWorld(): Promise<void> {
  await q(`DELETE FROM trip_charges WHERE transaction_id IN (SELECT id FROM transactions WHERE account_id = $1)`, [ACCT]);
  await q(`DELETE FROM gift_transactions WHERE transaction_id IN (SELECT id FROM transactions WHERE account_id = $1)`, [ACCT]);
  await q(`DELETE FROM gifts WHERE merchant = 'ZQTVPAGEGIFT'`);
  await q(`DELETE FROM transactions WHERE account_id = $1`, [ACCT]);
  // TV1d: the old plan table this cleanup also emptied is dropped; the trips' own rows cascade from the delete below.
  await q(`DELETE FROM trips WHERE name LIKE 'ZQTV %'`);
}

beforeAll(async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  auth = await conversionAuth('ZQTV page');
  await clearWorld();
  await q(`DELETE FROM household_members WHERE display_name LIKE 'ZQTV %'`);
  await q(`DELETE FROM accounts WHERE id = $1`, [ACCT]);
  await q(`INSERT INTO accounts (id, name, type, mask, access_token, track_transactions) VALUES ($1, 'ZQTV Card', 'credit', 'QTVP', 'zqtv-page-token', TRUE)`, [ACCT]);
  const ids = (await q(`INSERT INTO household_members (display_name) VALUES ('ZQTV Ann'), ('ZQTV Bob'), ('ZQTV Cy') RETURNING id`)).rows.map((r) => r.id as number);
  [ann, bob, cy] = ids.sort((a, b) => a - b);
}, 60_000);
beforeEach(clearWorld);
afterAll(async () => {
  await clearWorld();
  await q(`DELETE FROM household_members WHERE display_name LIKE 'ZQTV %'`);
  await q(`DELETE FROM accounts WHERE id = $1`, [ACCT]);
  await releaseConversionAuth(auth);
  vi.restoreAllMocks();
});

// ─── TB-P1 ───────────────────────────────────────────────────────────────────────────────────

describe('TB-P1: the tabs and the Date unknown group', () => {
  let world: Record<string, number>;
  beforeEach(async () => {
    world = {
      upDay: await item('Up Day', { start: '2099-03-01', end: '2099-03-04' }),
      upMonth: await item('Up Month', { precision: 'month', start: '2099-06', end: '2099-06' }),
      pastDay: await item('Past Day', { start: '2020-05-01', end: '2020-05-03' }),
      pastYear: await item('Past Year', { precision: 'year', start: '2018', end: '2018' }),
      u1: await undated('Undated One'),
      u2: await undated('Undated Two'),
    };
  });
  const mine = (html: string) => rowIds(html).filter((id) => Object.values(world).includes(id));
  it('lists only the upcoming rows on the default tab, in the API order', async () => {
    expect(mine(await travel())).toEqual([world.upDay, world.upMonth]);
  });
  it('lists the past rows by start, then the undated rows last, newest id first', async () => {
    expect(mine(await travel({ tab: 'past' }))).toEqual([world.pastDay, world.pastYear, world.u2, world.u1]);
  });
  it('draws exactly one Date unknown heading, after every dated row', async () => {
    const html = await travel({ tab: 'past' });
    expect(count(html, 'id="undated-heading"')).toBe(1);
    expect(html.indexOf('id="undated-heading"')).toBeGreaterThan(html.indexOf(`data-trip-id="${world.pastYear}"`));
    expect(html.indexOf('id="undated-heading"')).toBeLessThan(html.indexOf(`data-trip-id="${world.u2}"`));
  });
  it('says Date unknown nowhere on Upcoming', async () => {
    expect(await travel()).not.toContain('Date unknown');
  });
});

// ─── TB-P2 ───────────────────────────────────────────────────────────────────────────────────

describe('TB-P2: the links', () => {
  it('links every row to /travel/<id> and nothing to /trips or /places', async () => {
    const a = await item('Link A', { start: '2099-02-01' });
    const b = await undated('Link B');
    const up = await travel();
    const past = await travel({ tab: 'past' });
    expect(up).toContain(`href="/travel/${a}"`);
    expect(past).toContain(`href="/travel/${b}"`);
    for (const html of [up, past]) expect(html).not.toMatch(/href="\/(trips|places)/);
    expect(up).toContain('href="/travel/miles"');
  });
});

// ─── TB-P3 ───────────────────────────────────────────────────────────────────────────────────

describe('TB-P3: pending and went', () => {
  it('lists a pending past-dated item on Upcoming with its answers, not on Past', async () => {
    const p = await item('Pending', { start: '2020-03-01', needsConfirm: true, places: [['country', 'PT']], members: [ann] });
    const row = rowOf(await travel(), p);
    expect(textOf(row)).toContain('Did you go?');
    expect(row).toContain('data-answer-yes=""');
    expect(row).toContain('data-answer-remove=""');
    expect(rowIds(await travel({ tab: 'past' }))).not.toContain(p);
  });
  it('lists a went item with a future period on Past, with no flag', async () => {
    const w = await item('Went', { start: '2099-09-01', went: true });
    expect(rowIds(await travel())).not.toContain(w);
    const row = rowOf(await travel({ tab: 'past' }), w);
    expect(row).not.toBe('');
    expect(row).not.toContain('Did you go?');
  });
  it('moves the item to Past and its pin from hollow to filled after the Yes body', async () => {
    const p = await item('Answer', { start: '2020-03-01', needsConfirm: true, places: [['country', 'PT']], members: [ann] });
    const pin = `data-member="${ann}" data-kind="country" data-code="PT"`;
    const before = await travel();
    expect(before).toContain(`data-plan-pin="" ${pin}`);
    expect(before).not.toContain(`data-pin="" ${pin}`);
    expect((await patch(p, YES_BODY)).status).toBe(200);
    expect(rowIds(await travel())).not.toContain(p);
    const after = await travel({ tab: 'past' });
    expect(rowIds(after)).toContain(p);
    expect(after).toContain(`data-pin="" ${pin}`);
    expect(after).not.toContain(`data-plan-pin="" ${pin}`);
  });
  it('removes a pending item and its pins with Remove', async () => {
    const p = await item('Removed', { start: '2020-03-01', needsConfirm: true, places: [['country', 'PT']], members: [ann] });
    expect((await remove(p)).status).toBe(200);
    const html = await travel();
    expect(rowIds(html)).not.toContain(p);
    expect(html).not.toContain(`data-member="${ann}" data-kind="country" data-code="PT"`);
  });
});

// ─── TB-P4 ───────────────────────────────────────────────────────────────────────────────────

describe('TB-P4: who', () => {
  let ab: number, c: number, nobody: number;
  beforeEach(async () => {
    ab = await item('Ann Bob', { start: '2099-04-01', members: [ann, bob], places: [['country', 'FR']] });
    c = await item('Cy Only', { start: '2099-04-02', members: [cy], places: [['country', 'ES']] });
    nobody = await item('Nobody', { start: '2099-04-03' });
  });
  const mine = (html: string) => rowIds(html).filter((id) => [ab, c, nobody].includes(id));
  it('lists every item for Everyone, the memberless one included', async () => {
    expect(mine(await travel())).toEqual([ab, c, nobody]);
  });
  it('lists only Cy\'s item under who=Cy, focuses the map and marks the chip', async () => {
    const html = await travel({ who: String(cy) });
    expect(mine(html)).toEqual([c]);
    expect(html).toContain(`data-who="${cy}"`);
    expect(html).toMatch(new RegExp(`data-chip-link="${cy}" aria-current="true"`));
    expect(count(html, 'aria-current="true"')).toBe(1);
  });
  it.each(['999999', 'CYx', ['1', '2']])('treats who=%s as Everyone', async (raw) => {
    const who = raw === 'CYx' ? `${cy}x` : raw;
    const html = await travel({ who });
    expect(mine(html)).toEqual([ab, c, nobody]);
    expect(html).toContain('data-who="all"');
  });
});

// ─── TB-P5 ───────────────────────────────────────────────────────────────────────────────────

describe('TB-P5: the roll-up', () => {
  it('counts the dated items starting in the year, never the undated one, whatever the who', async () => {
    await item('Roll Budget', { precision: 'year', start: '2087', end: '2087', budget: '30.00' });
    const lines = await item('Roll Lines', { precision: 'month', start: '2087-05', end: '2087-05' });
    await line(lines, '10.00');
    await line(lines, '5.00');
    const u = await undated('Roll Undated', { budget: '99.00' });
    await line(u, '7.00');
    await item('Roll Old Visit', { precision: 'year', start: '2019', end: '2019', went: true, places: [['country', 'IT']], members: [ann] });
    const html = await travel({ year: '2087' });
    const roll = html.slice(html.indexOf('data-rollup="2087"'), html.indexOf('</section>', html.indexOf('data-rollup="2087"')));
    expect(textOf(roll)).toContain('Planned (2 items)');
    expect(roll).toMatch(/data-figure="planned"[^>]*>\$45\.00</);
    expect(roll).not.toContain('99');
    expect(textOf(roll)).toContain('An item with no date is never counted.');
    // TR1j A1: the roll-up's year links now keep `who`; its figures and words must still be the household's.
    const focused = await travel({ year: '2087', who: String(cy) });
    const froll = focused.slice(focused.indexOf('data-rollup="2087"'), focused.indexOf('</section>', focused.indexOf('data-rollup="2087"')));
    expect(froll.replaceAll(`&amp;who=${cy}`, '')).toBe(roll);
  });
  it('changes the figure with the year', async () => {
    await item('Roll Other', { precision: 'year', start: '2088', end: '2088', budget: '12.00' });
    const a = await travel({ year: '2088' });
    expect(a).toContain('data-rollup="2088"');
    expect(textOf(a.slice(a.indexOf('data-rollup="2088"')))).toContain('Planned (1 item)');
    const b = await travel({ year: '2089' });
    expect(textOf(b.slice(b.indexOf('data-rollup="2089"')))).toContain('Planned (0 items)');
  });
});

// ─── TB-P6 ───────────────────────────────────────────────────────────────────────────────────

describe('TB-P6: the money block', () => {
  it('draws Budget, Actual and the headline from the store\'s strings, and a gift-held charge changes neither for the recipient', async () => {
    const t = await item('Money', { start: '2099-04-01', budget: '50.00' });
    await charge(t, '12.00');
    const held = await charge(t, '30.00', 'ZQTVGIFT');
    await giftHold([held]);
    const owner = rowOf(await travel({}, auth.ownerId), t);
    expect(owner).toMatch(/data-figure="budget"[^>]*>\$50\.00</);
    expect(owner).toMatch(/data-figure="actual"[^>]*>\$12\.00</);
    expect(owner).toMatch(/data-figure="headline"[^>]*>\$38\.00</);
    const giver = rowOf(await travel({}, auth.giverId), t);
    expect(giver).toMatch(/data-figure="actual"[^>]*>\$42\.00</);
    expect(owner).not.toContain('ZQTVGIFT');
  });
  it('draws no money block for an item with only places (no zero, no dash)', async () => {
    const t = await item('Places Only', { start: '2099-04-05', places: [['country', 'JP']], members: [ann] });
    const row = rowOf(await travel(), t);
    expect(row).not.toBe('');
    expect(row).not.toContain('$0');
    expect(row).not.toContain('—');
    expect(row).not.toContain('<dl');
  });
});

// ─── TB-P7 ───────────────────────────────────────────────────────────────────────────────────

describe('TB-P7: the map', () => {
  beforeEach(async () => {
    await item('Ann Japan', { precision: 'year', start: '2019', end: '2019', places: [['country', 'JP'], ['country', 'JP', 'Kyoto']], members: [ann] });
    await item('Bob Japan', { precision: 'year', start: '2017', end: '2017', places: [['country', 'JP']], members: [bob] });
    await item('Bob France', { precision: 'month', start: '2099-06', end: '2099-06', places: [['country', 'FR']], members: [bob] });
    await item('Cy Japan', { precision: 'month', start: '2099-07', end: '2099-07', places: [['country', 'JP']], members: [cy] });
    await item('Cy Texas', { precision: 'year', start: '2015', end: '2015', places: [['state', 'TX']], members: [cy] });
    const orphan = await item('Orphan', { precision: 'year', start: '2016', end: '2016', members: [ann] });
    await q(`INSERT INTO trip_places (trip_id, place_kind, place_code) VALUES ($1, 'country', 'ZZ')`, [orphan]);
    // One item with three places and three members: listed once, counted once per member and place.
    await item('Many', { precision: 'year', start: '2014', end: '2014', places: [['country', 'IT'], ['country', 'IT', 'Rome'], ['country', 'GR']], members: [ann, bob, cy] });
  });
  const pins = (html: string, attr: 'data-pin' | 'data-plan-pin') =>
    [...html.matchAll(new RegExp(`${attr}="" data-member="(\\d+)" data-kind="(\\w+)" data-code="(\\w+)"`, 'g'))]
      .map((m) => [Number(m[1]), m[3]] as const).filter(([m]) => [ann, bob, cy].includes(m));
  it('draws one filled pin per visited fact on the world map, the typed place at its parent', async () => {
    const world = await travel();
    expect(pins(world, 'data-pin').map(([m, c]) => `${m === ann ? 'A' : m === bob ? 'B' : 'C'} ${c}`).sort())
      .toEqual(['A GR', 'A IT', 'A JP', 'B GR', 'B IT', 'B JP', 'C GR', 'C IT'].sort());
    expect(count(world, 'data-pin-row="country-JP"')).toBe(1);
    expect(world).not.toMatch(/Kyoto|Rome|data-code="ZZ"/);
  });
  it('draws a hollow pin only for a planned fact with no visited fact of the same member and place', async () => {
    const world = await travel();
    expect(pins(world, 'data-plan-pin').map(([m, c]) => `${m === bob ? 'B' : m === cy ? 'C' : 'A'} ${c}`).sort()).toEqual(['B FR', 'C JP']);
  });
  it('fills Japan for the two members who visited it and draws Texas on the US map', async () => {
    const world = await travel();
    expect(world).toMatch(/data-outline="JP" [^>]*data-visited="2"/);
    const us = await travel({ map: 'us' });
    expect(pins(us, 'data-pin')).toEqual([[cy, 'TX']]);
  });
  it('shows the answer\'s counts on the chips as literal text', async () => {
    const html = await travel();
    const chip = (id: number) => html.slice(html.indexOf(`data-member-chip="${id}"`), html.indexOf('</li>', html.indexOf(`data-member-chip="${id}"`)));
    expect(chip(ann)).toContain('>3 · 0 · 0<');
    expect(chip(bob)).toContain('>3 · 0 · 0<');
    expect(chip(cy)).toContain('>2 · 1 · 0<');
  });
  it('lists the three-place, three-member item once', async () => {
    expect(count(await travel({ tab: 'past' }), 'ZQTV Many<')).toBe(1);
  });
  it('words the tooltips from the items\' period labels', async () => {
    const { map, names } = await loadTravelPageMap();
    const members = travelMembers(map, names);
    const visits = travelVisits(map.facts);
    const tips = travelPinTips(layoutPlanPins(mapWorld, visits, travelHollowPins(map.facts, null)), members, map.facts);
    const jp = tips['country-JP'].lines.filter((l) => [ann, bob, cy].includes(l.memberId)).map((l) => l.detail);
    expect(jp).toEqual(['Visited 2019', 'Visited 2017', 'Planned July 2099']);
  });
});

// ─── TB-P8 ───────────────────────────────────────────────────────────────────────────────────

describe('TB-P8: the item page, dated', () => {
  it('renders the head, places and members, figures, lines, charges, Suggested and Add charges in order', async () => {
    const t = await item('Detail', { precision: 'month', start: '2099-04', end: '2099-04', budget: '40.00', places: [['country', 'JP'], ['country', 'JP', 'Kyoto']], members: [ann, cy] });
    await line(t, '25.00');
    await charge(t, '9.00');
    const html = await itemPage(t);
    const at = (s: string) => html.indexOf(s);
    const order = ['data-back="travel"', 'data-item-head=""', 'data-item-where=""', 'data-trip-figures=""', '>Planned</h2>', '>Charges</h2>', 'data-section="suggested"', '>Add charges</h2>'].map(at);
    expect(order.every((x, i) => x > 0 && (i === 0 || x > order[i - 1]))).toBe(true);
    expect(textOf(html)).toContain('Kyoto, Japan');
    expect(textOf(html)).toContain('ZQTV Ann');
    expect(textOf(html)).toContain('ZQTV Cy');
    // TR1w: every household member is a toggle chip, so Bob is named too, as a chip that is not pressed; and there is no
    // Edit mode: the name and the dates are buttons of their own.
    const chip = (id: number) => html.match(new RegExp(`<button [^>]*data-item-member-chip="${id}"[^>]*>`))?.[0] ?? '';
    expect(chip(ann)).toContain('aria-pressed="true"');
    expect(chip(cy)).toContain('aria-pressed="true"');
    expect(chip(bob)).toContain('aria-pressed="false"');
    expect(html).not.toContain('data-item-edit');
    expect(html).toMatch(/<button [^>]*aria-label="Edit name"/);
    expect(html).toMatch(/<button [^>]*aria-label="Edit dates"/);
    expect(html).toContain('href="/travel?tab=upcoming"');
  });
});

// ─── TB-P9 ───────────────────────────────────────────────────────────────────────────────────

describe('TB-P9: the item page, edge items', () => {
  it('renders an undated item as Date unknown with no throw', async () => {
    const u = await undated('Detail Undated', { places: [['country', 'JP']] });
    const html = await itemPage(u);
    expect(textOf(html)).toContain('Date unknown');
    expect(html).toContain('href="/travel?tab=past"');
    expect(html).toContain('data-no-member-note=""');
  });
  it('renders a pending item with its answers, still flagged with a future date', async () => {
    const p = await item('Detail Pending', { start: '2020-03-01', needsConfirm: true });
    expect(textOf(await itemPage(p))).toContain('Did you go?');
    // Failure mode 9: a date edit keeps the flag (D11, A0c), and the page still reads "Did you go?".
    expect((await patch(p, { precision: 'day', start: '2099-03-01', end: '2099-03-01' })).status).toBe(200);
    expect(textOf(await itemPage(p))).toContain('Did you go?');
  });
  it('refuses to undate a pending item, and the stored item is unchanged', async () => {
    const p = await item('Detail Pending Undate', { start: '2020-03-01', needsConfirm: true });
    const before = await detail(p);
    const r = await patch(p, editItemBody(before, { ...formValueOf(before), dated: false }));
    expect(r.status).toBe(400);
    expect(typeof r.body.error?.message).toBe('string');
    expect(await detail(p)).toEqual(before);
  });
  it('shows one Track expenses row and no money sections on an item with no budget, line or charge', async () => {
    const e = await item('Detail No Money', { start: '2020-05-01', went: true });
    const html = await itemPage(e);
    expect(html).toContain('data-expenses-closed=""');
    expect(textOf(html)).toContain('Track expenses');
    for (const s of ['data-trip-figures=""', '>Planned</h2>', '>Charges</h2>', '>Add charges</h2>']) expect(html).not.toContain(s);
  });
  it('marks a went item with a future period', async () => {
    const w = await item('Detail Went', { start: '2099-09-01', went: true });
    expect(await itemPage(w)).toContain('data-went=""');
  });
  it.each(['abc', '0', '-1', '007', '2147483648'])('answers 404 for the id %s', async (id) => {
    expect(await thrown(() => itemPage(id))).toMatch(/404/);
  });
  it('answers 404 for an unknown id', async () => {
    expect(await thrown(() => itemPage(2147483000))).toMatch(/404/);
  });
});

// ─── TB-P10 ──────────────────────────────────────────────────────────────────────────────────

describe('TB-P10: edits through the routes the UI uses', () => {
  it('adds a place and a member, then removes the member, then clears and restores the date', async () => {
    const t = await item('Edit', { start: '2099-08-01' });
    const pin = `data-member="${bob}" data-kind="country" data-code="NO"`;
    const d0 = await detail(t);
    const add = editItemBody(d0, { ...formValueOf(d0), places: [{ kind: 'country', code: 'NO' }], memberIds: [bob] });
    expect(add).toEqual({ places: [{ kind: 'country', code: 'NO', visitedOn: null, visitedUntil: null }], memberIds: [bob] });
    expect((await patch(t, add)).status).toBe(200);
    expect(await travel()).toContain(`data-plan-pin="" ${pin}`);
    const d1 = await detail(t);
    const drop = editItemBody(d1, { ...formValueOf(d1), memberIds: [] });
    expect(drop).toEqual({ memberIds: [] });
    expect((await patch(t, drop)).status).toBe(200);
    const after = await travel();
    expect(after).not.toContain(pin);
    expect(rowIds(after)).toContain(t);
    const d2 = await detail(t);
    const clear = editItemBody(d2, { ...formValueOf(d2), dated: false });
    expect(clear).toEqual({ precision: null, start: null, end: null });
    expect((await patch(t, clear)).status).toBe(200);
    const past = await travel({ tab: 'past' });
    expect(past.indexOf(`data-trip-id="${t}"`)).toBeGreaterThan(past.indexOf('id="undated-heading"'));
    const d3 = await detail(t);
    expect((await patch(t, editItemBody(d3, { ...formValueOf(d3), dated: true, precision: 'day', start: '2099-08-01', end: '' }))).status).toBe(200);
    expect(rowIds(await travel())).toContain(t);
  });
  it('ticks We already went on a future item: Past, and the pin from hollow to filled', async () => {
    const t = await item('Went Edit', { start: '2099-08-10', places: [['country', 'IS']], members: [cy] });
    const pin = `data-member="${cy}" data-kind="country" data-code="IS"`;
    expect(await travel()).toContain(`data-plan-pin="" ${pin}`);
    const d = await detail(t);
    expect(editItemBody(d, { ...formValueOf(d), went: true })).toEqual({ went: true });
    expect((await patch(t, { went: true })).status).toBe(200);
    const past = await travel({ tab: 'past' });
    expect(rowIds(past)).toContain(t);
    expect(past).toContain(`data-pin="" ${pin}`);
  });
  it('creates an undated item with a place from the Add body, listed under Date unknown', async () => {
    const body = createItemBody({ ...formValueOf(null), name: 'ZQTV Created', dated: false, places: [{ kind: 'country', code: 'CL' }], memberIds: [ann] });
    const r = await create(body);
    expect(r.status).toBe(201);
    const id = (r.body.data as TripDetail).id;
    const past = await travel({ tab: 'past' });
    expect(past.indexOf(`data-trip-id="${id}"`)).toBeGreaterThan(past.indexOf('id="undated-heading"'));
    expect(past).toContain(`data-pin="" data-member="${ann}" data-kind="country" data-code="CL"`);
  });
  it('deletes an item: its row, its pins and its chip counts go', async () => {
    const t = await item('Delete', { precision: 'year', start: '2012', end: '2012', places: [['country', 'NZ']], members: [ann] });
    const chip = (html: string) => html.slice(html.indexOf(`data-member-chip="${ann}"`), html.indexOf('</li>', html.indexOf(`data-member-chip="${ann}"`)));
    expect(chip(await travel())).toContain('>1 · 0 · 0<');
    expect((await remove(t)).status).toBe(200);
    const html = await travel({ tab: 'past' });
    expect(rowIds(html)).not.toContain(t);
    expect(html).not.toContain('data-code="NZ"');
    expect(chip(html)).toContain('>0 · 0 · 0<');
  });
  it('refuses a duplicate place with a sentence and leaves the item unchanged', async () => {
    const t = await item('Dup', { start: '2099-08-20', places: [['country', 'JP']] });
    const before = await detail(t);
    const r = await patch(t, { places: [{ kind: 'country', code: 'JP' }, { kind: 'country', code: 'JP' }] });
    expect(r.status).toBe(400);
    expect(r.body.error?.message).toMatch(/twice/);
    expect(await detail(t)).toEqual(before);
  });
});

// ─── TB-P11 ──────────────────────────────────────────────────────────────────────────────────

describe('TB-P11: the pin colour', () => {
  it('offers a colour another member holds as a disabled option, and the colour PATCH shows after a re-render', async () => {
    await q(`UPDATE household_members SET pin_color = 'blue' WHERE id = $1`, [ann]);
    await q(`UPDATE household_members SET pin_color = 'orange' WHERE id = $1`, [bob]);
    await q(`UPDATE household_members SET pin_color = 'green' WHERE id = $1`, [cy]);
    const html = await travel();
    const select = html.slice(html.indexOf(`data-colour-select="${ann}"`), html.indexOf('</select>', html.indexOf(`data-colour-select="${ann}"`)));
    expect(select).toMatch(/<option value="orange" disabled="">/);
    expect(select).not.toMatch(/<option value="blue" disabled="">/);
    const r = await call(memberRoute.PATCH, 'PATCH', `/api/v1/places/members/${ann}`, { id: String(ann) }, { pinColor: 'violet' });
    expect(r.status).toBe(200);
    const after = await travel();
    expect(after).toMatch(new RegExp(`data-colour-select="${ann}"[^>]*>`));
    expect(after.slice(after.indexOf(`data-colour-select="${ann}"`), after.indexOf('</select>', after.indexOf(`data-colour-select="${ann}"`)))).toMatch(/<option value="violet" selected="">/);
  });
  it('the page sends the colour to the members route only', async () => {
    const { readFileSync } = await import('node:fs');
    const src = readFileSync(new URL('../../../../components/PlacesMembers.tsx', import.meta.url), 'utf8');
    expect(src).toContain("placesRequest('PATCH', `/api/v1/places/members/${member.id}`, { pinColor });");
    expect(src).toContain('startRefresh(() => router.refresh());');
  });
});

// ─── TB-P12 ──────────────────────────────────────────────────────────────────────────────────

describe('TB-P12: scale and no cap', () => {
  it('renders 130 past items, none dropped', async () => {
    await q(`INSERT INTO trips (name, precision, start_text, end_text)
             SELECT 'ZQTV Scale ' || g, NULL, NULL, NULL FROM generate_series(1, 80) g`);
    await q(`INSERT INTO trips (name, precision, start_text, end_text)
             SELECT 'ZQTV Scale Dated ' || g, 'year', (1960 + g)::text, (1960 + g)::text FROM generate_series(1, 50) g`);
    const ids = new Set((await q(`SELECT id FROM trips WHERE name LIKE 'ZQTV Scale%'`)).rows.map((r) => r.id as number));
    const html = await travel({ tab: 'past' });
    expect(rowIds(html).filter((id) => ids.has(id))).toHaveLength(130);
  });
});

// ─── TB-P13 ──────────────────────────────────────────────────────────────────────────────────

describe('TB-P13: the fare line (TV1c: the fare block of an upcoming item, keyed by the item)', () => {
  /** A watch on the item itself (TV1c), and optionally one ok check on its current key, two days old. */
  async function watched(tripId: number, opts: { checks: boolean }): Promise<void> {
    const today = (await one(`SELECT to_char(CURRENT_DATE, 'YYYY-MM-DD') AS d`)).d as string;
    await q(`INSERT INTO fare_settings (singleton, home_airports) VALUES (TRUE, '{ZQA}') ON CONFLICT (singleton) DO UPDATE SET home_airports = '{ZQA}'`);
    await q(`INSERT INTO trip_fare_watches (trip_id, destinations, nights) VALUES ($1, '{HND}', 5)`, [tripId]);
    if (!opts.checks) return;
    const planDate = (await one('SELECT start_text FROM trips WHERE id = $1', [tripId])).start_text as string;
    const s = planFareSearches({ today, planDate, nights: 5, members: 1, homeAirports: ['ZQA'], destinations: ['HND'] }).searches[0]
      ?? { searchKey: `${planDate}|zqtv-not-current`, outboundDate: planDate, returnDate: '2099-12-31', adults: 1, departureIds: 'ZQA', arrivalIds: 'HND' };
    await q(`INSERT INTO fare_checks (trip_id, search_key, outbound_date, return_date, adults, departure_ids, arrival_ids, status, price, checked_on)
             VALUES ($1, $2, $3::date, $4::date, $5, $6, $7, 'ok', 450, CURRENT_DATE - 2)`,
    [tripId, s.searchKey, s.outboundDate, s.returnDate, s.adults, s.departureIds, s.arrivalIds]);
  }
  const in30 = async () => (await one(`SELECT to_char(CURRENT_DATE + 30, 'YYYY-MM-DD') AS d`)).d as string;
  afterAll(async () => { await q(`DELETE FROM fare_settings`); });
  it('shows the fare line and one Fares control on an upcoming item with a watch and a stored check', async () => {
    const t = await item('Fare', { start: await in30() });
    await watched(t, { checks: true });
    const html = await itemPage(t);
    const fare = html.slice(html.indexOf('<p data-item-fare=""'), html.indexOf('</p>', html.indexOf('data-item-fare=""')));
    expect(textOf(fare)).toBe(`Fare ${formatFarePrice(450)} 2 days ago`);
    // The line itself is still only words; the control is the block's one button beside it.
    expect(fare).not.toMatch(/<button|<form|<input/);
    expect([...html.matchAll(/data-fare-open="(\d+)"[^>]*>([^<]*)</g)].map((m) => [Number(m[1]), m[2]])).toEqual([[t, 'Fares']]);
  });
  it('offers Watch fares and no line on an upcoming item with no watch, and nothing on a past item with one', async () => {
    const plain = await item('No Fare', { start: '2099-05-02' });
    const plainHtml = await itemPage(plain);
    expect(plainHtml).not.toContain('data-item-fare');
    expect([...plainHtml.matchAll(/data-fare-open="(\d+)"[^>]*>([^<]*)</g)].map((m) => [Number(m[1]), m[2]])).toEqual([[plain, 'Watch fares']]);
    const past = await item('Past Fare', { start: '2020-05-02' });
    await watched(past, { checks: true });
    const pastHtml = await itemPage(past);
    expect(pastHtml).not.toContain('data-item-fare');
    expect(pastHtml).not.toContain('data-fare-open');
  });
  it('says the one sentence and offers no control on an upcoming year item with no watch', async () => {
    const year = await item('Year Fare', { precision: 'year', start: '2099' });
    const html = await itemPage(year);
    expect(html).not.toContain('data-fare-open');
    expect(textOf(html)).toContain('Fare watching needs a trip with a day or a month.');
  });
  it('keeps the page whole and draws no fare block when the fare read fails', async () => {
    const t = await item('Fare Fails', { start: '2099-05-03' });
    await watched(t, { checks: false });
    rec.fail.add('fare');
    const html = await itemPage(t);
    expect(html).not.toContain('data-item-fare');
    expect(html).not.toContain('data-fare-open');
    expect(html).toContain('data-item-head=""');
  });
  it('keeps the page whole and draws no fare block when the fare settings read fails', async () => {
    const t = await item('Fare Settings Fail', { start: '2099-05-04' });
    rec.fail.add('settings');
    const html = await itemPage(t);
    expect(html).not.toContain('data-fare-open');
    expect(html).not.toContain('Fare watching');
    expect(html).toContain('data-item-head=""');
  });
  it('draws the home airports control on /travel when the settings load, and omits it when they throw', async () => {
    expect(await travel()).toContain('data-fare-home=""');
    rec.fail.add('settings');
    const html = await travel();
    expect(html).not.toContain('data-fare-home=""');
    expect(html).toContain('data-header="tabs"');
  });
});

// ─── Each load fails on its own ──────────────────────────────────────────────────────────────

describe('the Travel page\'s loads fail independently', () => {
  it('says one red sentence for a failed map and still lists the items', async () => {
    const t = await item('Map Fails', { start: '2099-05-04' });
    rec.fail.add('map');
    const html = await travel();
    expect(count(html, 'Travel could not be loaded. Reload the page to try again.')).toBe(1);
    expect(html).not.toContain('data-map=');
    expect(rowIds(html)).toContain(t);
  });
  it('redirects the four legacy tab values to /travel/miles and keeps the others', async () => {
    for (const tab of ['balances', 'trips', 'certificates', 'inbox']) {
      expect(await thrown(() => travel({ tab, z: '1' }))).toContain(`/travel/miles?tab=${tab}&z=1`);
    }
    for (const tab of ['past', 'Balances', ['trips', 'past']]) expect(await thrown(() => travel({ tab }))).toBeNull();
  });
});
