// P8-42i — the /travel balances table fed by the real loaders and a real Postgres (T42i-I1, T42i-I2).
//
// TIER 2, collected by `vitest.integration.config.mts` with the scratch-database guard in its setup
// files. I1 renders the real server page (`TravelPage`, called with a `searchParams` promise and with no
// props at all), and the board again from each signed-in user's `GET /api/v1/loyalty` answer, so every
// mark on a row is proved to come from what the server decided: `screenshotDue`, the expiry findings
// and the transfers' `overdue` flag. Beside each marked case sits one the server does NOT mark though a
// client-side rule would (a 400-day-old reading the inbox covers, an instrument 61 days out, a transfer
// side exactly ten days old), so a re-derived mark fails here.
//
// I2 renders the board with `today` set to Postgres's own CURRENT_DATE text, read from the database and
// never from a JS clock, so the age words are checked against the same day the readings were dated by.
//
// EVERY DATE IS POSTGRES'S: each fixture date is an offset from CURRENT_DATE inside the INSERT.
// EVERYTHING IS FABRICATED: ZQ42I programs and people, member numbers and codes built here, balances of
// small whole numbers.
//
// CLEANUP IS OF THIS FILE'S OWN ROWS (`ZQ42I …` programs and people, in foreign-key order), then the
// auth tables through `resetAuth`.

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextRequest } from 'next/server';
import db from '@/lib/db';
import TravelPage from '@/app/travel/miles/page';
import TravelBoard from '@/components/TravelBoard';
import { loadOverview } from '@/lib/loyaltyStore';
import { loadLoyaltyExpiry } from '@/lib/loyaltyAlertStore';
import { loadTransfers } from '@/lib/loyaltyTransferStore';
import type { LoyaltyOverview } from '@b8/contracts/loyalty';
import { bootstrapOwner, cookie, enrolSecondUser, ORIGIN, resetAuth, type EnrolledUser } from '../auth/secondUserTestKit';
import { GET as overviewGET } from './route';

// The board's client components ask for a router; rendered to a string here, nothing navigates.
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {} }) }));

const q = <R extends Record<string, unknown> = Record<string, unknown>>(sql: string, values: unknown[] = []) => db.query<R>(sql, values);
let seq = 0;
const next = () => ++seq;

const NUMBER_CANARY = 'ZQ42I-FULL-NUMBER-7K';
const CODE_CANARY = 'ZQ42ICODECANARY9';

async function clearWorld(): Promise<void> {
  const zq = `(SELECT id FROM loyalty_programs WHERE name LIKE 'ZQ42I%')`;
  const ms = `(SELECT id FROM loyalty_memberships WHERE program_id IN ${zq})`;
  await q(`DELETE FROM loyalty_inbox_reads WHERE program_id IN ${zq}`);
  await q(`DELETE FROM loyalty_transfers WHERE out_program_id IN ${zq} OR in_program_id IN ${zq}`);
  await q(`DELETE FROM loyalty_stays WHERE program_id IN ${zq}`);
  await q(`DELETE FROM loyalty_instruments WHERE membership_id IN ${ms}`);
  await q(`DELETE FROM loyalty_observations WHERE membership_id IN ${ms}`);
  await q(`DELETE FROM loyalty_inactivity_rules WHERE program_id IN ${zq}`);
  await q(`DELETE FROM loyalty_sender_domains WHERE program_id IN ${zq}`);
  await q(`DELETE FROM loyalty_memberships WHERE program_id IN ${zq}`);
  await q(`DELETE FROM loyalty_programs WHERE name LIKE 'ZQ42I%'`);
  await q(`DELETE FROM household_members WHERE display_name LIKE 'ZQ42I%'`);
}

const program = async (name: string, kind: string, unit = 'points') =>
  (await q<{ id: number }>('INSERT INTO loyalty_programs (name, kind, default_unit) VALUES ($1, $2, $3) RETURNING id', [name, kind, unit])).rows[0].id;
const member = async (name: string) =>
  (await q<{ id: number }>('INSERT INTO household_members (display_name) VALUES ($1) RETURNING id', [name])).rows[0].id;
const membership = async (memberId: number, programId: number, number: string | null = null) =>
  (await q<{ id: number }>('INSERT INTO loyalty_memberships (member_id, program_id, member_number) VALUES ($1, $2, $3) RETURNING id', [memberId, programId, number])).rows[0].id;
/** A typed reading dated `days` from Postgres's today (negative: in the past). */
const reading = (membershipId: number, days: number, balance: string, unit = 'points') =>
  q(`INSERT INTO loyalty_observations (membership_id, as_of, balance, unit, source) VALUES ($1, CURRENT_DATE + $2::int, $3::numeric, $4, 'typed')`,
    [membershipId, days, balance, unit]);
const readingOn = (membershipId: number, date: string, balance: string, unit = 'points') =>
  q(`INSERT INTO loyalty_observations (membership_id, as_of, balance, unit, source) VALUES ($1, $2::date, $3::numeric, $4, 'typed')`, [membershipId, date, balance, unit]);
const instrument = (membershipId: number, days: number) =>
  q(`INSERT INTO loyalty_instruments (membership_id, kind, description, expires_on, source) VALUES ($1, 'free_night', $2, CURRENT_DATE + $3::int, 'typed')`,
    [membershipId, `ZQ42I night ${next()}`, days]);
/** A typed one-sided transfer leaving `membershipId`, dated `days` from today. */
const transferOut = (membershipId: number, programId: number, days: number) =>
  q(`INSERT INTO loyalty_transfers (out_program_id, out_membership_id, out_amount, out_date, out_source) VALUES ($1, $2, '4', CURRENT_DATE + $3::int, 'typed')`,
    [programId, membershipId, days]);
/** The program is covered by the inbox: a sender domain seen recently and a settled read that carried the membership's balance. */
async function covered(programId: number, membershipId: number): Promise<void> {
  await q(`INSERT INTO loyalty_sender_domains (program_id, domain, last_seen_on) VALUES ($1, $2, CURRENT_DATE - 3)`, [programId, `zq42i-${next()}.test`]);
  await q(
    `INSERT INTO loyalty_inbox_reads (dedupe_key, program_id, received_on, state, attempts, suffix, balance, unit, as_of, program_check,
                                      membership_id, observation_id, read_on, resolved_on)
     SELECT $1, $2, CURRENT_DATE - 1, 'applied', 1, 'ZQK', o.balance, o.unit, o.as_of, 'match', $3, o.id, CURRENT_DATE, CURRENT_DATE
       FROM loyalty_observations o WHERE o.membership_id = $3 ORDER BY o.id DESC LIMIT 1`,
    [createHash('sha256').update(`zq42i-${next()}`).digest('hex'), programId, membershipId]
  );
}
const pgToday = async () => (await q<{ d: string }>('SELECT CURRENT_DATE::text AS d')).rows[0].d;
const anchorFor = async (daysAhead: number, months: number) =>
  (await q<{ d: string }>('SELECT (CURRENT_DATE + $1::int - make_interval(months => $2))::date::text AS d', [daysAhead, months])).rows[0].d;

/** Each row element's markup, by membership id. */
function rows(html: string): Map<number, string> {
  const at = [...html.matchAll(/<div data-membership-id="(\d+)"/g)];
  return new Map(at.map((m, i) => [Number(m[1]), html.slice(m.index, i + 1 < at.length ? at[i + 1].index : html.length)]));
}
/** The marks on each row, as `kind` lists (expiry once per finding). */
const marksOf = (html: string) =>
  new Map([...rows(html)].map(([id, row]) => [id, [...row.matchAll(/data-attention="([a-z]+)"/g)].map((m) => m[1])]));
const cellsOf = (row: string) => row.slice(0, row.indexOf(' hidden=""'));
const textOf = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const strip = (html: string) => html.replace(/<!-- -->/g, '');

async function page(params?: Record<string, string>): Promise<string> {
  const run = TravelPage as unknown as (p?: { searchParams: Promise<Record<string, string>> }) => Promise<ReactElement>;
  const el = params === undefined ? await run() : await run({ searchParams: Promise.resolve(params) });
  return strip(renderToStaticMarkup(createElement(() => el)));
}
async function overviewAs(who: EnrolledUser): Promise<LoyaltyOverview> {
  const res = await overviewGET(new NextRequest(`${ORIGIN}/api/v1/loyalty`, { headers: { host: 'localhost:3000', ...cookie(who.token) } }));
  expect(res.status).toBe(200);
  return (await res.json()).data as LoyaltyOverview;
}

let owner: EnrolledUser;
let two: EnrolledUser;

beforeAll(async () => {
  await clearWorld();
  await resetAuth();
  owner = await bootstrapOwner();
  two = await enrolSecondUser(owner.token);
}, 60_000);
beforeEach(clearWorld);
afterAll(async () => {
  await clearWorld();
  await resetAuth();
});

describe('the /travel balances table on the real loaders (P8-42i)', () => {
  it('T42i-I1: the dot, the expiry words and the transfer tag only where the server put them, the same for both users, and no secret in the page', async () => {
    const hotels = await program('ZQ42I Due Hotels', 'hotel');
    const air = await program('ZQ42I Quiet Air', 'airline', 'miles');
    const bank = await program('ZQ42I Bank Points', 'card_currency');
    const ana = await member('ZQ42I Ana');
    const ben = await member('ZQ42I Ben');

    // No sender domain and no reading: the server lists it.
    const due = await membership(ana, hotels, NUMBER_CANARY);
    await q(`INSERT INTO loyalty_stays (membership_id, program_id, confirmation_code, check_in, check_out, state, source)
             VALUES ($1, $2, $3, CURRENT_DATE - 5, CURRENT_DATE - 3, 'booked', 'typed')`, [due, hotels, CODE_CANARY]);
    // A reading 400 days old on a program the inbox covers: the server does not list it.
    const old = await membership(ben, air);
    await reading(old, -400, '7', 'miles');
    await covered(air, old);
    await instrument(old, 61); // outside the window: no finding
    // A fresh reading and an instrument five days out: one finding.
    const inst = await membership(ana, bank);
    await reading(inst, -2, '5');
    await instrument(inst, 5);
    // A rule that makes this membership lapse inside the window.
    const lapse = await membership(ben, bank);
    await q('INSERT INTO loyalty_inactivity_rules (program_id, months) VALUES ($1, 12)', [bank]);
    await readingOn(lapse, await anchorFor(20, 12), '6');
    // Typed one-sided transfers: eleven days old is overdue, exactly ten is not. (The ten-day one sits on
    // the airline, which has no rule: a transfer is activity, and on the bank it would move the lapse.)
    await transferOut(inst, bank, -11);
    await transferOut(old, air, -10);
    const ours = [due, old, inst, lapse];

    const overview = await loadOverview();
    const listed = overview.inboxRead.screenshotDue;
    expect(listed).toContain(due);
    expect(listed).not.toContain(old);
    const transfers = (await loadTransfers()).transfers;
    expect(transfers.filter((t) => t.overdue).map((t) => t.from?.membershipId)).toEqual([inst]);
    const findings = (await loadLoyaltyExpiry()).findings.filter((f) => ours.includes(f.membershipId));
    expect(findings.map((f) => [f.kind, f.membershipId]).sort()).toEqual([['inactivity', lapse], ['instrument_expiry', inst]]);

    const html = await page({ tab: 'balances' });
    const marks = marksOf(html);
    // The dot exactly on the rows the server listed, and on no other.
    for (const id of ours) expect(marks.get(id)!.includes('screenshot'), `dot on ${id}`).toBe(listed.includes(id));
    expect(marks.get(due)).toEqual(['screenshot']);
    expect(marks.get(old)).toEqual([]);
    // One expiry mark for the five-day instrument on its own row; the 61-day one marks nothing.
    expect(marks.get(inst)!.filter((k) => k === 'expiry')).toHaveLength(1);
    expect(rows(html).get(inst)!).toContain('a certificate or credit expires in 5 days');
    expect(marks.get(lapse)!.filter((k) => k === 'expiry')).toHaveLength(1);
    expect(rows(html).get(lapse)!).toMatch(/membership lapses in \d+ days? without activity/);
    // The tag only on the eleven-day transfer's row.
    expect([...marks].filter(([, k]) => k.includes('transfer')).map(([id]) => id)).toEqual([inst]);
    // P8-42i11: no filter bar, so the marks feed no chip count (removed: the `Needs attention <n>` chip
    // equal to the distinct marked rows); the marks themselves are asserted on the rows above.
    const marked = [...marks.values()].filter((k) => k.length > 0).length;
    expect(marked).toBeGreaterThanOrEqual(3);
    expect(html).not.toContain('data-filter');
    expect(html).not.toContain('Needs attention');

    // The page with no props at all renders the same Balances table.
    const bare = await page();
    expect(marksOf(bare)).toEqual(marks);
    expect(bare).toMatch(/data-tab="balances" aria-current="page"/);
    // Both signed-in users' payloads give identical marks: the page has no per-user filter.
    const expiry = await loadLoyaltyExpiry();
    const all = await loadTransfers();
    for (const who of [owner, two]) {
      const board = strip(renderToStaticMarkup(createElement(TravelBoard, { overview: await overviewAs(who), expiry, transfers: all })));
      expect(marksOf(board), `marks for user ${who.userId}`).toEqual(marks);
    }

    // No full member number or confirmation code in any tab's html; the masked forms only.
    for (const tab of ['balances', 'trips', 'certificates', 'inbox']) {
      const t = await page({ tab });
      expect(t, tab).not.toContain(NUMBER_CANARY);
      expect(t, tab).not.toContain(CODE_CANARY);
    }
    expect(html).toContain('••••R-7K');
  }, 60_000);

  it('T42i-I2: the age words for readings dated by Postgres, a future reading as today, and a dash for no reading', async () => {
    const hotels = await program('ZQ42I Age Hotels', 'hotel');
    const ids: Record<string, number> = {};
    for (const [label, days] of [['d0', 0], ['d1', -1], ['d12', -12], ['d100', -100], ['ahead', 1]] as const) {
      ids[label] = await membership(await member(`ZQ42I Age ${label}`), hotels);
      await reading(ids[label], days, '3');
    }
    const none = await membership(await member('ZQ42I Age none'), hotels);

    const today = await pgToday();
    const html = strip(renderToStaticMarkup(createElement(TravelBoard, { overview: await loadOverview(), today })));
    const r = rows(html);
    const cell = (id: number) => textOf(cellsOf(r.get(id)!));
    expect(cell(ids.d0)).toContain('today');
    expect(cell(ids.d1)).toContain('yesterday');
    expect(cell(ids.d12)).toContain('12 days ago');
    expect(cell(ids.d100)).toContain('3 months ago');
    expect(cell(ids.ahead)).toContain('today');
    // P8-42i2 D1: the age alone; the readings are typed, and no row says so.
    for (const k of Object.keys(ids)) expect(cell(ids[k]).replace('Update from screenshot', ''), k).not.toMatch(/\b(typed|email|screenshot|imported)\b|ago ·|today ·|yesterday ·/);
    expect(cell(ids.ahead)).not.toContain('-1');
    for (const k of Object.keys(ids)) expect(cell(ids[k]), k).toContain('3 points');
    // No observation: the dash for the balance and for Updated, never a zero.
    expect(cell(none).match(/—/g)?.length ?? 0).toBeGreaterThanOrEqual(2);
    expect(cell(none)).not.toMatch(/(^|\s)0(\s|$)/);
    expect(cell(none)).not.toContain('points');
  }, 60_000);
});
