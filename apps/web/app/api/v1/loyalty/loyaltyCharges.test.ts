// P8-42e2c — stay charges through the real route, pass, loader and Postgres (I1–I8): which ledger
// rows are candidates and which are offered (the hard filters, the window, the text signal, the cap);
// what the daily pass links and dissolves, and what it never touches; the confirm, reject and unlink
// actions with their one refusal body and their behaviour under concurrency; gift-held rows for every
// viewer; payload privacy; no write outside the two link tables; the scheduler hook; and the list's
// order and cap.
//
// TIER 2, collected by `vitest.integration.config.mts`. Two people sign in through the real passkey
// path (`../auth/secondUserTestKit.ts`); a read-scope token is minted with `createPersonalToken`.
// Every handler is called directly with a `NextRequest`.
//
// EVERYTHING IS FABRICATED: programs, people, accounts and properties named `ZQ42E …`, account ids
// starting `ZQ42E`, confirmation codes generated here, gift merchants `ZQ42E …`, amounts that are a
// repeated digit built from their parts, and dates as offsets from Postgres's CURRENT_DATE. Charge
// texts start `ZQ42EX` unless a case is about the program's word, so that the program signal (every
// program here is named `ZQ42E Hotels …`, first qualifying word `zq42e`) only fires where meant.
//
// Ledger rows, stays and memberships are written with raw SQL; a link or a rejection is made only
// through the pass or the route. The link tables are read directly only where a case is about their
// rows themselves (idempotence, "the link row still exists", "no rejection was recorded").
//
// PARAMETERS ARE BOUND BY A TEMPLATE TAG (`q`), which numbers them itself: no placeholder is written
// by hand in this file.
//
// CLEANUP IS OF THIS SUITE'S OWN ROWS, in foreign-key order: links and rejections, gift links and
// gifts, ledger rows and their transfer groups, stays (their redemptions go with them), instruments,
// memberships, accounts, programs and people of `ZQ42E …`, then the auth tables through `resetAuth`.
// Every spy is restored in `afterAll`.

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextRequest } from 'next/server';
import db from '@/lib/db';
import { createPersonalToken } from '@/lib/authSession';
import * as chargeStore from '@/lib/loyaltyChargeStore';
import * as chargePass from '@/lib/loyaltyChargeMatch';
import * as loyalty from '@b8/contracts/loyalty';
import TravelPage from '@/app/travel/miles/page';
import { bearer, bootstrapOwner, cookie, enrolSecondUser, ORIGIN, resetAuth, type EnrolledUser } from '../auth/secondUserTestKit';
import * as chargeRoute from './stays/[id]/charge/route';

// The board's client components ask for a router; rendered to a string here, nothing navigates.
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {} }) }));

// ─── The modules under test, reached as namespaces ─────────────────────────────────────────────

function exported<T>(mod: Record<string, unknown>, name: string): T {
  expect(typeof mod[name], `${name} is exported`).toBe('function');
  return mod[name] as T;
}
type Payload = loyalty.LoyaltyStayCharges;
type Entry = loyalty.LoyaltyStayChargeEntry;
const load = () => exported<() => Promise<Payload>>(chargeStore, 'loadStayCharges')();
const pass = () => exported<() => Promise<{ linked: number; dissolved: number }>>(chargePass, 'matchStayCharges')();
const daily = () => exported<() => Promise<void>>(chargePass, 'runLoyaltyChargeMatchDaily')();
function schema(name: string): { safeParse(v: unknown): { success: boolean } } {
  const s = (loyalty as Record<string, unknown>)[name] as { safeParse?: unknown } | undefined;
  expect(typeof s?.safeParse, `${name} is exported`).toBe('function');
  return s as { safeParse(v: unknown): { success: boolean } };
}

// ─── The world ─────────────────────────────────────────────────────────────────────────────────

const PARAM = '$';
/** One statement from a template: every interpolated value becomes a bound parameter, numbered here. */
async function q<T = Record<string, unknown>>(strings: TemplateStringsArray, ...values: unknown[]): Promise<T[]> {
  const text = strings.slice(1).reduce((t, s, i) => `${t}${PARAM}${i + 1}${s}`, strings[0]);
  return (await db.query(text, values)).rows as T[];
}

const OURS = `SELECT id FROM loyalty_programs WHERE name LIKE 'ZQ42E%'`;
const MEMBERSHIPS = `SELECT id FROM loyalty_memberships WHERE program_id IN (${OURS})`;
const OUR_STAYS = `SELECT id FROM loyalty_stays WHERE program_id IN (${OURS})`;
const OUR_ROWS = `SELECT id FROM transactions WHERE account_id LIKE 'ZQ42E%'`;
const transferGroups: number[] = [];

async function clearWorld(): Promise<void> {
  await db.query(`DELETE FROM loyalty_stay_charges WHERE stay_id IN (${OUR_STAYS}) OR transaction_id IN (${OUR_ROWS})`);
  await db.query(`DELETE FROM loyalty_stay_charge_rejections WHERE stay_id IN (${OUR_STAYS}) OR transaction_id IN (${OUR_ROWS})`);
  await db.query(`DELETE FROM gift_transactions WHERE gift_id IN (SELECT id FROM gifts WHERE merchant LIKE 'ZQ42E%')`);
  await db.query(`DELETE FROM gifts WHERE merchant LIKE 'ZQ42E%'`);
  await db.query(`DELETE FROM transactions WHERE account_id LIKE 'ZQ42E%'`);
  if (transferGroups.length) await q`DELETE FROM transfer_groups WHERE id = ANY(${transferGroups.splice(0)}::int[])`;
  await db.query(`DELETE FROM loyalty_stays WHERE program_id IN (${OURS})`);
  await db.query(`DELETE FROM loyalty_instruments WHERE membership_id IN (${MEMBERSHIPS})`);
  await db.query(`DELETE FROM loyalty_memberships WHERE program_id IN (${OURS})`);
  await db.query(`DELETE FROM accounts WHERE id LIKE 'ZQ42E%'`);
  await db.query(`DELETE FROM loyalty_programs WHERE name LIKE 'ZQ42E%'`);
  await db.query(`DELETE FROM household_members WHERE display_name LIKE 'ZQ42E%'`);
}

const NUMBER = 'ZQ42ENUMBERCANARY7K9X';
/** A charge amount: a repeated digit, two integer digits and two decimals, built from parts. */
const A = (d: string) => [d.repeat(2), d.repeat(2)].join('.');
const AMOUNT = A('1');
const AMOUNT_2 = A('2');
let seq = 0;

/** An account; `landscape` decides operational or capital. */
async function account(landscape: 'operational' | 'capital' = 'operational', type = 'credit'): Promise<string> {
  seq++;
  const id = `ZQ42E-ACCT-${seq}`;
  await q`INSERT INTO accounts (id, name, type, landscape) VALUES (${id}, ${`ZQ42E Account ${seq}`}, ${type}, ${landscape})`;
  return id;
}

interface Hotel { programId: number; m: number; card: string | null; programName: string }
/** A hotel program with one membership, its card linked unless `card` is false. */
async function hotel(tag: string, opts: { card?: boolean } = {}): Promise<Hotel> {
  seq++;
  const programName = `ZQ42E Hotels ${tag} ${seq}`;
  const programId = (await q<{ id: number }>`INSERT INTO loyalty_programs (name, kind, default_unit) VALUES (${programName}, 'hotel', 'points') RETURNING id`)[0].id;
  const member = (await q<{ id: number }>`INSERT INTO household_members (display_name) VALUES (${`ZQ42E Guest ${tag} ${seq}`}) RETURNING id`)[0].id;
  let card: string | null = null;
  if (opts.card !== false) {
    card = `ZQ42E-CARD-${seq}`;
    await q`INSERT INTO accounts (id, name, type) VALUES (${card}, ${`ZQ42E Card ${seq}`}, 'credit')`;
  }
  const m = (await q<{ id: number }>`
    INSERT INTO loyalty_memberships (member_id, program_id, member_number, card_account_id)
    VALUES (${member}, ${programId}, ${`${NUMBER}${seq}`}, ${card}) RETURNING id`)[0].id;
  return { programId, m, card, programName };
}

const codes: string[] = [];
interface StayOpts { inDay?: number; outDay?: number; property?: string | null; award?: boolean | null; state?: 'booked' | 'cancelled'; code?: string }
/** A stay written directly, its dates as offsets from CURRENT_DATE. Returns its id. */
async function stay(m: number, o: StayOpts = {}): Promise<number> {
  seq++;
  const code = o.code ?? `ZQ42ES${String(seq).padStart(4, '0')}`;
  codes.push(code);
  return (await q<{ id: number }>`
    INSERT INTO loyalty_stays (membership_id, program_id, confirmation_code, check_in, check_out, property, state, source, award)
    SELECT id, program_id, ${code}, CURRENT_DATE + ${o.inDay ?? -2}::int, CURRENT_DATE + ${o.outDay ?? 0}::int,
           ${o.property === undefined ? 'ZQ42E Grand Springfield' : o.property}, ${o.state ?? 'booked'}, 'typed', ${o.award ?? null}::boolean
      FROM loyalty_memberships WHERE id = ${m} RETURNING id`)[0].id;
}

interface ChargeOpts { day?: number; amount?: string; text?: string | null; merchant?: string | null; hidden?: boolean; transfer?: boolean; note?: string | null; raw?: string | null }
/** One ledger row on `acct`, dated `CURRENT_DATE + day` by Postgres. Returns its id. */
async function charge(acct: string, o: ChargeOpts = {}): Promise<number> {
  seq++;
  let group: number | null = null;
  if (o.transfer) {
    group = (await q<{ id: number }>`INSERT INTO transfer_groups DEFAULT VALUES RETURNING id`)[0].id;
    transferGroups.push(group);
  }
  return (await q<{ id: number }>`
    INSERT INTO transactions (plaid_transaction_id, account_id, date, amount, name, merchant_name, hidden, transfer_group_id, note, plaid_raw)
    VALUES (${`zq42e-${seq}`}, ${acct}, CURRENT_DATE + ${o.day ?? 0}::int, ${o.amount ?? AMOUNT}::numeric,
            ${o.text === undefined ? 'ZQ42EX GRAND SPRINGFIELD' : o.text}, ${o.merchant ?? null}, ${o.hidden ?? false}, ${group},
            ${o.note ?? null}, ${o.raw ?? null}::jsonb)
    RETURNING id`)[0].id;
}

/** A gift held until `revealDay` (offset from CURRENT_DATE) over the row `transactionId`. Returns the gift id. */
async function hold(transactionId: number, revealDay = 30): Promise<number> {
  seq++;
  const gift = (await q<{ id: number }>`
    INSERT INTO gifts (giver_user_id, recipient_user_id, merchant, window_start, window_end, reveal_date, state)
    VALUES (${two.userId}, ${owner.userId}, ${`ZQ42E GIFT ${seq}`}, CURRENT_DATE - 10, CURRENT_DATE - 1, CURRENT_DATE + ${revealDay}::int, 'matched')
    RETURNING id`)[0].id;
  await q`INSERT INTO gift_transactions (transaction_id, gift_id, prior_mapped_category, prior_rule_applied) VALUES (${transactionId}, ${gift}, NULL, FALSE)`;
  return gift;
}

const entryOf = async (stayId: number): Promise<Entry | undefined> => (await load()).charges.find((e) => e.stayId === stayId);
const offerIds = (e: Entry | undefined) => (e?.offers ?? []).map((o) => o.transactionId);
/** The link rows of our stays, raw: only for the cases about the rows themselves. */
const linkRows = () => q<{ id: number; stay_id: number; transaction_id: number; source: string; created_at: string }>`
  SELECT id, stay_id, transaction_id, source, created_at::text FROM loyalty_stay_charges ORDER BY id`;
const rejectionRows = () => q<{ stay_id: number; transaction_id: number }>`
  SELECT stay_id, transaction_id FROM loyalty_stay_charge_rejections ORDER BY stay_id, transaction_id`;
/** The whole stored state of the two link tables, for "nothing changed". */
const linkState = async () => JSON.stringify([await linkRows(), await rejectionRows()]);

// ─── Requests ──────────────────────────────────────────────────────────────────────────────────

type Handler = (r: NextRequest, c: { params: Promise<{ id: string }> }) => Promise<Response>;
type Who = EnrolledUser | { bearer: string } | null;
interface Answer { status: number; text: string; body: { success?: boolean; data?: { charge: Entry | null }; error?: { code: string; message: string } } }
const heard: string[] = [];
const auth = (who: Who) => (who === null ? {} : 'bearer' in who ? bearer(who.bearer) : cookie(who.token));
async function act(stayId: number | string, body: unknown, who: Who = owner): Promise<Answer> {
  const req = new NextRequest(`${ORIGIN}/api/v1/loyalty/stays/${stayId}/charge`, {
    method: 'POST',
    headers: { host: 'localhost:3000', 'content-type': 'application/json', ...auth(who) },
    body: JSON.stringify(body),
  } as ConstructorParameters<typeof NextRequest>[1]);
  const r = await exported<Handler>(chargeRoute, 'POST')(req, { params: Promise.resolve({ id: String(stayId) }) });
  const text = await r.text();
  heard.push(text);
  let parsed: Answer['body'] = {};
  try { parsed = JSON.parse(text); } catch { /* not JSON */ }
  return { status: r.status, text, body: parsed };
}
const confirm = (s: number, t: number, who: Who = owner) => act(s, { action: 'confirm', transactionId: t }, who);
const reject = (s: number, t: number, who: Who = owner) => act(s, { action: 'reject', transactionId: t }, who);
const unlink = (s: number, who: Who = owner) => act(s, { action: 'unlink' }, who);

/** The /travel page as rendered on the server, its comments stripped. */
async function travel(): Promise<string> {
  const page = await (TravelPage as unknown as (p: { searchParams: Promise<Record<string, string>> }) => Promise<ReactElement>)({ searchParams: Promise.resolve({ tab: 'trips' }) });
  const html = renderToStaticMarkup(createElement(() => page)).replace(/<!-- -->/g, '');
  heard.push(html);
  return html;
}
const sectionOf = (html: string, heading: string) => {
  const start = html.indexOf(`>${heading}</h2>`);
  return start < 0 ? '' : html.slice(start, html.indexOf('</section>', start));
};

let owner: EnrolledUser;
let two: EnrolledUser;
let readTok: { bearer: string };
const lines: string[] = [];
/** Every payload the loader returned in this file, as JSON. */
const payloads: string[] = [];

beforeAll(async () => {
  const capture = (...args: unknown[]) => { lines.push(args.map(String).join(' ')); };
  for (const m of ['log', 'info', 'warn', 'error', 'debug'] as const) vi.spyOn(console, m).mockImplementation(capture);
  await clearWorld();
  await resetAuth();
  owner = await bootstrapOwner();
  two = await enrolSecondUser(owner.token);
  readTok = { bearer: (await createPersonalToken({ label: 'zq42e read', scope: 'read', userId: owner.userId })).token };
}, 60_000);
beforeEach(async () => {
  await clearWorld();
});
afterAll(async () => {
  await clearWorld();
  await resetAuth();
  vi.restoreAllMocks();
});

describe('stay charges (P8-42e2c)', () => {
  it('T42e2c-I1: only a positive, visible, non-transfer, operational row in the window whose text names the stay is offered; three at most, newest first', async () => {
    const h = await hotel('I1');
    const card = h.card as string;
    const s = await stay(h.m, { inDay: -2, outDay: 0 });
    const good = await charge(card, { day: 0, text: 'ZQ42EX GRAND SPRINGFIELD' });
    const capital = await account('capital');
    const elsewhere = await hotel('I1b');
    const other = await stay(elsewhere.m, { inDay: -2, outDay: 0, property: 'ZQ42E Copper Lake' });
    const linkedElsewhere = await charge(card, { day: 0, text: 'ZQ42EX GRAND SPRINGFIELD COPPER LAKE' });
    expect((await confirm(other, linkedElsewhere)).status).toBe(200);
    const excluded = {
      refund: await charge(card, { day: 0, amount: `-${AMOUNT}` }),
      zero: await charge(card, { day: 0, amount: '0.00' }),
      hidden: await charge(card, { day: 0, hidden: true }),
      transfer: await charge(card, { day: 0, text: 'Transfer ZQ42EX GRAND SPRINGFIELD', transfer: true }),
      capital: await charge(capital, { day: 0 }),
      oneWord: await charge(card, { day: 0, text: 'ZQ42EX GRAND CAFE' }),
      partial: await charge(card, { day: 0, text: 'ZQ42EX GRANDS SPRINGFIELDS' }),
      before: await charge(card, { day: -3 }),
      after: await charge(card, { day: 8 }),
      held: await charge(card, { day: 0 }),
    };
    await hold(excluded.held);
    let e = await entryOf(s);
    expect(e?.match).toBe('offered');
    expect(offerIds(e)).toEqual([good]);
    expect(e?.offers[0].onLinkedCard).toBe(true);
    expect(e?.offers[0].amount).toBe(AMOUNT);
    for (const [why, id] of Object.entries({ ...excluded, linkedElsewhere })) expect(offerIds(e), why).not.toContain(id);

    // Both ends of the window are inside it.
    const atIn = await charge(card, { day: -2 });
    const atOut7 = await charge(card, { day: 7 });
    expect(offerIds(await entryOf(s))).toEqual([atOut7, good, atIn]);
    // A row on another account that passes everything else is offered, not on the linked card.
    await q`DELETE FROM transactions WHERE id = ${atIn}`;
    const plain = await account('operational', 'depository');
    const otherAccount = await charge(plain, { day: 1 });
    e = await entryOf(s);
    expect(offerIds(e)).toEqual([atOut7, otherAccount, good]);
    expect(e?.offers.map((o) => o.onLinkedCard)).toEqual([true, false, true]);
    // Four candidates: the three newest (ties by id descending), the fourth absent until the newest goes.
    const tie = await charge(card, { day: 7 });
    expect(offerIds(await entryOf(s))).toEqual([tie, atOut7, otherAccount]);
    await q`DELETE FROM transactions WHERE id = ${tie}`;
    expect(offerIds(await entryOf(s))).toEqual([atOut7, otherAccount, good]);

    // A cancelled stay is offered nothing; the program's word offers to a stay with no property; neither, nothing.
    const c = await hotel('I1c');
    const cancelled = await stay(c.m, { inDay: -40, outDay: -38, property: 'ZQ42E Ember Ridge', state: 'cancelled' });
    await charge(c.card as string, { day: -39, text: 'ZQ42EX EMBER RIDGE' });
    const p = await hotel('I1p');
    const byProgram = await stay(p.m, { inDay: -80, outDay: -78, property: null });
    const programRow = await charge(p.card as string, { day: -79, text: 'ZQ42E FOLIO' });
    const n = await hotel('I1n');
    const neither = await stay(n.m, { inDay: -120, outDay: -118, property: null });
    await charge(n.card as string, { day: -119, text: 'ZQ42EX FOLIO' });
    const payload = await load();
    payloads.push(JSON.stringify(payload));
    expect(payload.charges.find((x) => x.stayId === cancelled)).toBeUndefined();
    expect(offerIds(payload.charges.find((x) => x.stayId === byProgram))).toEqual([programRow]);
    expect(payload.charges.find((x) => x.stayId === neither)).toBeUndefined();
    expect(payload.charges.every((x) => x.match === 'matched' || x.offers.length > 0)).toBe(true);
  }, 60_000);

  it('T42e2c-I2: the pass links only the confident case, is idempotent, dissolves an auto link that stopped holding, keeps a confirmed one, and never re-links a rejected pair', async () => {
    const base = async (tag: string, property: string, stayOpts: StayOpts = {}, hotelOpts: { card?: boolean } = {}) => {
      const h = await hotel(tag, hotelOpts);
      const s = await stay(h.m, { property, ...stayOpts });
      return { h, s, text: `ZQ42EX ${property.replace('ZQ42E ', '').toUpperCase()}` };
    };
    // Linked: the plain case, award null and award false.
    const plain = await base('I2a', 'ZQ42E Amber Falls');
    const plainRow = await charge(plain.h.card as string, { text: plain.text });
    const notAward = await base('I2f', 'ZQ42E Birch Quay', { award: false });
    const notAwardRow = await charge(notAward.h.card as string, { text: notAward.text });
    // Not linked, each left offered.
    const award = await base('I2b', 'ZQ42E Cedar Point', { award: true });
    const awardRow = await charge(award.h.card as string, { text: award.text });
    const offCard = await base('I2c', 'ZQ42E Dune Crest');
    const offCardRow = await charge(await account(), { text: offCard.text });
    const noCard = await base('I2d', 'ZQ42E Elm Harbor', {}, { card: false });
    const noCardRow = await charge(await account(), { text: noCard.text });
    const twoRows = await base('I2e', 'ZQ42E Fern Gully');
    const twoA = await charge(twoRows.h.card as string, { text: twoRows.text, day: -1 });
    const twoB = await charge(twoRows.h.card as string, { text: twoRows.text, day: 0 });
    const twinA = await base('I2t', 'ZQ42E Twin Oaks');
    const twinB = await base('I2u', 'ZQ42E Twin Oaks');
    const twinRow = await charge(twinA.h.card as string, { text: twinA.text });

    expect(await pass()).toEqual({ linked: 2, dissolved: 0 });
    const e = await entryOf(plain.s);
    expect([e?.match, e?.source, e?.charge?.transactionId, e?.charge?.amount, e?.offers]).toEqual(['matched', 'auto', plainRow, AMOUNT, []]);
    expect(e?.charge?.postedOn).toBe((await q<{ d: string }>`SELECT CURRENT_DATE::text AS d`)[0].d);
    expect(e?.charge?.accountName).toMatch(/^ZQ42E Card /);
    expect((await entryOf(notAward.s))?.charge?.transactionId).toBe(notAwardRow);
    expect(offerIds(await entryOf(award.s))).toEqual([awardRow]);
    expect(offerIds(await entryOf(offCard.s))).toEqual([offCardRow]);
    expect(offerIds(await entryOf(noCard.s))).toEqual([noCardRow]);
    expect(offerIds(await entryOf(twoRows.s))).toEqual([twoB, twoA]);
    expect(offerIds(await entryOf(twinA.s))).toEqual([twinRow]);
    expect(offerIds(await entryOf(twinB.s))).toEqual([twinRow]);
    // Idempotent: nothing new, nothing dissolved, every link row as it was.
    const before = await linkRows();
    expect(before).toHaveLength(2);
    expect(await pass()).toEqual({ linked: 0, dissolved: 0 });
    expect(await linkRows()).toEqual(before);

    // Dissolving: each raw change ends its auto link at the next pass, and records no rejection.
    await clearWorld();
    const cases = ['cancel', 'redate', 'award', 'hidden', 'transfer', 'refund', 'nocard'] as const;
    const made: Record<string, { s: number; row: number; h: Hotel }> = {};
    for (const [k, name] of cases.entries()) {
      const b = await base(`I2x${k}`, `ZQ42E Dissolve ${['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo', 'Foxtrot', 'Golf'][k]}`);
      made[name] = { s: b.s, row: await charge(b.h.card as string, { text: b.text }), h: b.h };
    }
    expect(await pass()).toEqual({ linked: cases.length, dissolved: 0 });
    await q`UPDATE loyalty_stays SET state = 'cancelled' WHERE id = ${made.cancel.s}`;
    await q`UPDATE loyalty_stays SET check_in = CURRENT_DATE + 30, check_out = CURRENT_DATE + 32 WHERE id = ${made.redate.s}`;
    await q`UPDATE loyalty_stays SET award = TRUE WHERE id = ${made.award.s}`;
    await q`UPDATE transactions SET hidden = TRUE WHERE id = ${made.hidden.row}`;
    const group = (await q<{ id: number }>`INSERT INTO transfer_groups DEFAULT VALUES RETURNING id`)[0].id;
    transferGroups.push(group);
    await q`UPDATE transactions SET transfer_group_id = ${group} WHERE id = ${made.transfer.row}`;
    await q`UPDATE transactions SET amount = ${`-${AMOUNT}`}::numeric WHERE id = ${made.refund.row}`;
    await q`UPDATE loyalty_memberships SET card_account_id = NULL WHERE id = ${made.nocard.h.m}`;
    expect(await pass()).toEqual({ linked: 0, dissolved: cases.length });
    expect(await linkRows()).toEqual([]);
    expect(await rejectionRows()).toEqual([]);
    // Still a candidate: offered again (no rejection). No longer one: absent.
    expect(offerIds(await entryOf(made.award.s))).toEqual([made.award.row]);
    const nocard = await entryOf(made.nocard.s);
    expect([offerIds(nocard), nocard?.offers[0].onLinkedCard]).toEqual([[made.nocard.row], false]);
    for (const k of ['cancel', 'redate', 'hidden', 'transfer', 'refund']) expect(await entryOf(made[k].s), k).toBeUndefined();

    // A second plausible row arriving after a link does not dissolve it.
    await clearWorld();
    const sticky = await base('I2s', 'ZQ42E Sticky Pines');
    const first = await charge(sticky.h.card as string, { text: sticky.text, day: -1 });
    expect((await pass()).linked).toBe(1);
    await charge(sticky.h.card as string, { text: sticky.text, day: 0 });
    expect(await pass()).toEqual({ linked: 0, dissolved: 0 });
    expect((await entryOf(sticky.s))?.charge?.transactionId).toBe(first);

    // A confirmed link survives every change; only an unlink or a deletion ends it.
    await clearWorld();
    const kept: { s: number; row: number }[] = [];
    for (const [k, word] of ['Kestrel', 'Lupine', 'Marten', 'Nettle', 'Osprey', 'Plover'].entries()) {
      const b = await base(`I2k${k}`, `ZQ42E Kept ${word}`);
      const row = await charge(b.h.card as string, { text: b.text });
      expect((await confirm(b.s, row)).status).toBe(200);
      kept.push({ s: b.s, row });
    }
    await q`UPDATE loyalty_stays SET state = 'cancelled' WHERE id = ${kept[0].s}`;
    await q`UPDATE loyalty_stays SET check_in = CURRENT_DATE + 300, check_out = CURRENT_DATE + 302 WHERE id = ${kept[1].s}`;
    await q`UPDATE loyalty_stays SET award = TRUE WHERE id = ${kept[2].s}`;
    await q`UPDATE transactions SET hidden = TRUE WHERE id = ${kept[3].row}`;
    expect(await pass()).toEqual({ linked: 0, dissolved: 0 });
    for (const k of kept.slice(0, 4)) {
      const x = await entryOf(k.s);
      expect([x?.match, x?.source, x?.charge?.transactionId]).toEqual(['matched', 'confirmed', k.row]);
    }
    expect((await entryOf(kept[0].s))?.state).toBe('cancelled');
    expect((await unlink(kept[3].s)).status).toBe(200);
    expect(await entryOf(kept[3].s)).toBeUndefined();
    await q`DELETE FROM transactions WHERE id = ${kept[4].row}`;
    expect(await entryOf(kept[4].s)).toBeUndefined();
    await q`DELETE FROM loyalty_stays WHERE id = ${kept[5].s}`;
    expect((await linkRows()).map((l) => l.stay_id).sort()).toEqual([kept[0].s, kept[1].s, kept[2].s].sort());

    // A confirmed link whose row a sync rewrote to a refund (SPEC.md A2). It cannot be shown, so its
    // stay has no entry, yet the person can still unlink it: 200, and a rejection as for any unlink.
    await clearWorld();
    const undo = await base('I2n', 'ZQ42E Minus Quay');
    const undoRow = await charge(undo.h.card as string, { text: undo.text });
    expect((await confirm(undo.s, undoRow)).status).toBe(200);
    await q`UPDATE transactions SET amount = ${`-${AMOUNT}`}::numeric WHERE id = ${undoRow}`;
    expect(await entryOf(undo.s)).toBeUndefined();
    const undoAnswer = await unlink(undo.s);
    expect([undoAnswer.status, undoAnswer.body.data?.charge]).toEqual([200, null]);
    expect(await linkRows()).toEqual([]);
    expect(await rejectionRows()).toEqual([{ stay_id: undo.s, transaction_id: undoRow }]);
    // The same setup left to the pass: the link ends with no rejection, and the stay is weighed afresh
    // by the same pass, which links the one positive row now on the card.
    await clearWorld();
    const ended = await base('I2m', 'ZQ42E Minus Harbor');
    const endedRow = await charge(ended.h.card as string, { text: ended.text, day: -1 });
    expect((await confirm(ended.s, endedRow)).status).toBe(200);
    await q`UPDATE transactions SET amount = ${`-${AMOUNT}`}::numeric WHERE id = ${endedRow}`;
    const fresh = await charge(ended.h.card as string, { text: ended.text, day: 0 });
    expect(await pass()).toEqual({ linked: 1, dissolved: 1 });
    expect(await rejectionRows()).toEqual([]);
    expect((await linkRows()).map((l) => [l.stay_id, l.transaction_id, l.source])).toEqual([[ended.s, fresh, 'auto']]);
    const relisted = await entryOf(ended.s);
    expect([relisted?.match, relisted?.charge?.transactionId]).toEqual(['matched', fresh]);

    // A rejected pair is never auto-linked again, whatever changes.
    await clearWorld();
    const refused = await base('I2r', 'ZQ42E Refused Bay');
    const refusedRow = await charge(refused.h.card as string, { text: refused.text });
    expect((await reject(refused.s, refusedRow)).status).toBe(200);
    expect(await pass()).toEqual({ linked: 0, dissolved: 0 });
    await q`UPDATE transactions SET date = CURRENT_DATE - 1 WHERE id = ${refusedRow}`;
    expect(await pass()).toEqual({ linked: 0, dissolved: 0 });
    expect(await entryOf(refused.s)).toBeUndefined();
    // An auto link the person undid is not re-linked by the next pass.
    const undone = await base('I2v', 'ZQ42E Undone Bay');
    await charge(undone.h.card as string, { text: undone.text });
    expect((await pass()).linked).toBe(1);
    expect((await unlink(undone.s)).status).toBe(200);
    expect(await pass()).toEqual({ linked: 0, dissolved: 0 });
    expect(await entryOf(undone.s)).toBeUndefined();

    // A hundred stays, each with its one row: one link each, no row linked twice, even with two passes at once.
    await clearWorld();
    const bulk = await hotel('I2bulk');
    await q`
      INSERT INTO loyalty_stays (membership_id, program_id, confirmation_code, check_in, check_out, property, state, source, award)
      SELECT m.id, m.program_id, 'ZQ42EB' || lpad(g::text, 4, '0'), CURRENT_DATE - 2, CURRENT_DATE, 'ZQ42E Lot' || g || ' Wing' || g, 'booked', 'typed', NULL
        FROM loyalty_memberships m, generate_series(1, 100) g WHERE m.id = ${bulk.m}`;
    await q`
      INSERT INTO transactions (plaid_transaction_id, account_id, date, amount, name)
      SELECT 'zq42e-bulk-' || g, ${bulk.card}, CURRENT_DATE, ${AMOUNT}::numeric, 'ZQ42EX LOT' || g || ' WING' || g FROM generate_series(1, 100) g`;
    const runs = await Promise.all([pass(), pass()]);
    expect(runs[0].linked + runs[1].linked).toBe(100);
    const links = await linkRows();
    expect(links).toHaveLength(100);
    expect(new Set(links.map((l) => l.stay_id)).size).toBe(100);
    expect(new Set(links.map((l) => l.transaction_id)).size).toBe(100);
  }, 120_000);

  it('T42e2c-I3: confirm, reject and unlink act on offered charges only, refuse with one body, and one stay gets one charge under concurrency', async () => {
    const h = await hotel('I3');
    const card = h.card as string;
    // Confirm.
    const s1 = await stay(h.m, { inDay: -2, outDay: 0, property: 'ZQ42E Alder Cove' });
    const c1 = await charge(card, { text: 'ZQ42EX ALDER COVE' });
    const ok1 = await confirm(s1, c1);
    expect(ok1.status).toBe(200);
    expect(schema('LoyaltyStayChargeResponseSchema').safeParse(ok1.body).success).toBe(true);
    expect([ok1.body.data?.charge?.match, ok1.body.data?.charge?.source, ok1.body.data?.charge?.charge?.transactionId]).toEqual(['matched', 'confirmed', c1]);
    expect(await entryOf(s1)).toEqual(ok1.body.data?.charge);
    // Reject: gone from the offers, not offered or confirmable again after a change that would qualify it.
    const s2 = await stay(h.m, { inDay: -2, outDay: 0, property: 'ZQ42E Birch Cove' });
    const c2 = await charge(card, { text: 'ZQ42EX BIRCH COVE' });
    const c2b = await charge(card, { text: 'ZQ42EX BIRCH COVE', day: -1 });
    const r2 = await reject(s2, c2);
    expect(r2.status).toBe(200);
    expect(offerIds(r2.body.data?.charge ?? undefined)).toEqual([c2b]);
    await q`UPDATE transactions SET date = CURRENT_DATE - 1, amount = ${AMOUNT_2}::numeric WHERE id = ${c2}`;
    expect(offerIds(await entryOf(s2))).toEqual([c2b]);
    // Unlink an auto link and a confirmed one: unmatched, the pair rejected, never re-linked or confirmable.
    const h3 = await hotel('I3u');
    const s3 = await stay(h3.m, { inDay: -2, outDay: 0, property: 'ZQ42E Cinder Cove' });
    const c3 = await charge(h3.card as string, { text: 'ZQ42EX CINDER COVE' });
    await pass();
    expect((await entryOf(s3))?.source).toBe('auto');
    const u3 = await unlink(s3);
    expect([u3.status, u3.body.data?.charge]).toEqual([200, null]);
    expect((await pass()).linked).toBe(0);
    const u1 = await unlink(s1);
    expect([u1.status, u1.body.data?.charge]).toEqual([200, null]);
    expect(await rejectionRows()).toEqual(expect.arrayContaining([{ stay_id: s3, transaction_id: c3 }, { stay_id: s1, transaction_id: c1 }, { stay_id: s2, transaction_id: c2 }]));

    // Refusals: one byte-identical body, nothing changed.
    const r = await stay(h.m, { inDay: -2, outDay: 0, property: 'ZQ42E Dahlia Cove' });
    const text = 'ZQ42EX DAHLIA COVE';
    // Four candidates: the fourth shares the oldest day with the third and has the lower id, so it sorts last.
    const notShown = await charge(card, { text, day: -2 });
    const offeredRows = [await charge(card, { text, day: 0 }), await charge(card, { text, day: -1 }), await charge(card, { text, day: -2 })];
    expect(offerIds(await entryOf(r))).toEqual(offeredRows);
    const held = await charge(card, { text });
    await hold(held);
    const refundRow = await charge(card, { text, amount: `-${AMOUNT}` });
    const hiddenRow = await charge(card, { text, hidden: true });
    const capitalRow = await charge(await account('capital'), { text });
    const outside = await charge(card, { text, day: 9 });
    const rejectedRow = await charge(card, { text, day: -59 });
    const sR = await stay(h.m, { inDay: -60, outDay: -58, property: 'ZQ42E Dahlia Cove' });
    expect((await reject(sR, rejectedRow)).status).toBe(200);
    const elsewhereStay = await stay(h.m, { inDay: -30, outDay: -28, property: 'ZQ42E Dahlia Cove' });
    const elsewhereRow = await charge(card, { text, day: -29 });
    expect((await confirm(elsewhereStay, elsewhereRow)).status).toBe(200);
    // Move the linked row into r's window: it is still linked elsewhere, so never r's.
    await q`UPDATE transactions SET date = CURRENT_DATE - 1 WHERE id = ${elsewhereRow}`;
    const cancelledStay = await stay(h.m, { inDay: -2, outDay: 0, property: 'ZQ42E Dahlia Cove', state: 'cancelled' });
    const stateBefore = await linkState();
    const refusals: [string, () => Promise<Answer>][] = [
      ['a row that does not exist', () => confirm(r, 2 ** 30)],
      ['a held row', () => confirm(r, held)],
      ['a refund', () => confirm(r, refundRow)],
      ['a hidden row', () => confirm(r, hiddenRow)],
      ['a capital row', () => confirm(r, capitalRow)],
      ['a row linked to another stay', () => confirm(r, elsewhereRow)],
      ['a row outside the window', () => confirm(r, outside)],
      ['a rejected pair', () => confirm(sR, rejectedRow)],
      ['an offer beyond the top three', () => confirm(r, notShown)],
      ['confirm on a stay that holds a link', () => confirm(elsewhereStay, offeredRows[0])],
      ['confirm on a cancelled stay', () => confirm(cancelledStay, offeredRows[0])],
      ['unlink with no link', () => unlink(r)],
      ['reject of a row not offered', () => reject(r, notShown)],
      ['reject of a held row', () => reject(r, held)],
    ];
    const bodies = new Set<string>();
    for (const [why, call] of refusals) {
      const a = await call();
      expect([why, a.status, a.body.error?.code]).toEqual([why, 400, 'INVALID_INPUT']);
      bodies.add(a.text);
      for (const leak of [String(held), AMOUNT, 'ZQ42E Card', 'ZQ42E Account', ...codes]) expect(a.text, why).not.toContain(leak);
    }
    expect(bodies.size).toBe(1);
    expect(await linkState()).toBe(stateBefore);
    // Malformed bodies, the stay id, the credential.
    for (const bad of [{ action: 'pick', transactionId: offeredRows[0] }, { action: 'confirm' }, { action: 'confirm', transactionId: offeredRows[0], extra: 1 },
      { action: 'confirm', transactionId: String(offeredRows[0]) }, { action: 'unlink', transactionId: offeredRows[0] }]) {
      expect((await act(r, bad)).status, JSON.stringify(bad)).toBe(400);
    }
    const unknown = await act(2 ** 30, { action: 'unlink' });
    expect([unknown.status, unknown.body.error?.code]).toEqual([404, 'NOT_FOUND']);
    expect((await act('zq', { action: 'unlink' })).status).toBe(400);
    expect((await confirm(r, offeredRows[0], null)).status).toBe(401);
    const scoped = await confirm(r, offeredRows[0], readTok);
    expect([scoped.status, scoped.body.error?.code]).toEqual([403, 'INSUFFICIENT_SCOPE']);
    expect(await linkState()).toBe(stateBefore);

    // Concurrency: two confirms of one row for two stays; a confirm racing the pass.
    await clearWorld();
    const ca = await hotel('I3ca');
    const cb = await hotel('I3cb');
    const sa = await stay(ca.m, { property: 'ZQ42E Shared Cove' });
    const sb = await stay(cb.m, { property: 'ZQ42E Shared Cove' });
    const shared = await charge(ca.card as string, { text: 'ZQ42EX SHARED COVE' });
    // The race is made certain rather than likely: a lock on the row (which writes nothing) holds both
    // confirms at their INSERT, after each has already found the row offered, until both are waiting.
    // Only the database's one-link-per-row guard can then refuse the second.
    const gate = await db.connect();
    let both: Answer[];
    try {
      await gate.query('BEGIN');
      await gate.query(`SELECT 1 FROM transactions WHERE id = ${Number(shared)} FOR UPDATE`);
      const racing = Promise.all([confirm(sa, shared), confirm(sb, shared, two)]);
      for (let k = 0; k < 200; k++) {
        const waiting = (await q<{ n: number }>`
          SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock'`)[0].n;
        if (waiting >= 2) break;
        await new Promise((r) => setTimeout(r, 25));
      }
      await gate.query('COMMIT');
      both = await racing;
    } finally {
      gate.release();
    }
    expect(both.map((x) => x.status).sort()).toEqual([200, 400]);
    expect((await linkRows()).filter((l) => l.transaction_id === shared)).toHaveLength(1);
    // The stay's row lock already serialises two actions on one stay, so no request can reach the
    // one-link-per-stay guard. The guard is still the last word if a future writer skips the lock,
    // so it is checked directly: a second link for an already linked stay is a unique violation.
    const winner = (await linkRows()).find((l) => l.transaction_id === shared)!.stay_id;
    const spare = await charge(ca.card as string, { day: -3, text: 'ZQ42EX SHARED COVE' });
    const second = await db
      .query(`INSERT INTO loyalty_stay_charges (stay_id, transaction_id, source) VALUES (${Number(winner)}, ${Number(spare)}, 'confirmed')`)
      .then(() => 'inserted', (e: { code?: string }) => e.code);
    expect(second).toBe('23505');
    const pr = await hotel('I3race');
    const sp = await stay(pr.m, { property: 'ZQ42E Racing Cove' });
    const raced = await charge(pr.card as string, { text: 'ZQ42EX RACING COVE' });
    const [tap, run] = await Promise.all([confirm(sp, raced), pass()]);
    expect([200, 400]).toContain(tap.status);
    expect(run.dissolved).toBe(0);
    expect((await linkRows()).filter((l) => l.stay_id === sp || l.transaction_id === raced)).toHaveLength(1);
  }, 120_000);

  it('T42e2c-I4: a gift-held row is a candidate for nobody, its link is hidden for everyone until the reveal, and no text of it escapes', async () => {
    const CANARY = 'ZQ42EHELDCANARY';
    const h = await hotel('I4');
    const card = h.card as string;
    const s = await stay(h.m, { property: 'ZQ42E Hidden Grove' });
    const held = await charge(card, {
      text: `ZQ42EX HIDDEN GROVE ${CANARY}`, merchant: `${CANARY} merchant`, note: `${CANARY} note`, raw: JSON.stringify({ zq: `${CANARY} raw` }),
    });
    const gift = await hold(held);
    // A masked row's text is the label `Gift`, so a property named exactly that would match the label
    // itself: only the gift-held filter keeps such a row from being offered or auto-linked.
    const named = await hotel('I4g');
    const giftNamed = await stay(named.m, { property: 'Gift', inDay: -50, outDay: -48 });
    await hold(await charge(named.card as string, { day: -49, text: 'ZQ42EX GIFT' }));
    // The loader and the pass take no viewer: there is no per-person answer to give.
    expect([chargeStore.loadStayCharges.length, chargePass.matchStayCharges.length, chargePass.runLoyaltyChargeMatchDaily.length]).toEqual([0, 0, 0]);
    expect(await entryOf(s)).toBeUndefined();
    expect(await entryOf(giftNamed)).toBeUndefined();
    expect(await pass()).toEqual({ linked: 0, dissolved: 0 });
    const missing = await confirm(s, 2 ** 30);
    const asOwner = await confirm(s, held, owner);
    const asTwo = await confirm(s, held, two);
    expect([asOwner.status, asTwo.status]).toEqual([400, 400]);
    expect(asOwner.text).toBe(missing.text);
    expect(asTwo.text).toBe(missing.text);
    expect(sectionOf(await travel(), 'Stay charges')).toBe('');
    // After the reveal: offered, and linkable.
    await q`UPDATE gifts SET reveal_date = CURRENT_DATE - 1 WHERE id = ${gift}`;
    expect(offerIds(await entryOf(s))).toEqual([held]);
    expect((await confirm(s, held, two)).status).toBe(200);

    // Linked first (by the pass, and by a confirm), held afterwards: hidden for everyone, the rows kept, back after the reveal.
    await clearWorld();
    const ap = await hotel('I4a');
    const sAuto = await stay(ap.m, { property: 'ZQ42E Later Grove' });
    const rowAuto = await charge(ap.card as string, { text: 'ZQ42EX LATER GROVE' });
    expect((await pass()).linked).toBe(1);
    const cp = await hotel('I4c');
    const sMine = await stay(cp.m, { property: 'ZQ42E Mine Grove', award: true });
    const rowMine = await charge(cp.card as string, { text: 'ZQ42EX MINE GROVE' });
    expect((await confirm(sMine, rowMine)).status).toBe(200);
    const gifts = [await hold(rowAuto), await hold(rowMine)];
    const hiddenPayload = await load();
    payloads.push(JSON.stringify(hiddenPayload));
    expect(hiddenPayload.charges.find((e) => e.stayId === sAuto)).toBeUndefined();
    expect(hiddenPayload.charges.find((e) => e.stayId === sMine)).toBeUndefined();
    expect((await linkRows()).map((l) => l.stay_id).sort()).toEqual([sAuto, sMine].sort());
    // A hidden link cannot be unlinked either: the answer would disclose it.
    const hiddenUnlink = await unlink(sMine, two);
    expect(hiddenUnlink.status).toBe(400);
    expect(hiddenUnlink.text).toBe(missing.text);
    expect(sectionOf(await travel(), 'Stay charges')).toBe('');
    for (const g of gifts) await q`UPDATE gifts SET reveal_date = CURRENT_DATE - 1 WHERE id = ${g}`;
    expect((await entryOf(sAuto))?.charge?.transactionId).toBe(rowAuto);
    expect((await entryOf(sMine))?.charge?.transactionId).toBe(rowMine);
    // One page for both people: the route's answers for each are byte-identical too.
    const a1 = await act(sMine, { action: 'confirm', transactionId: rowAuto }, owner);
    const a2 = await act(sMine, { action: 'confirm', transactionId: rowAuto }, two);
    expect(a1.text).toBe(a2.text);
    const section = sectionOf(await travel(), 'Stay charges');
    expect(section).toContain('$' + AMOUNT);
    expect(section).not.toContain(CANARY);

    // A confirmed link whose row is gift-held AND a refund (SPEC.md A2): the pass keeps it, hidden,
    // and unlink is still refused with the shared body, since accepting it would disclose the link.
    await clearWorld();
    const np = await hotel('I4n');
    const sNeg = await stay(np.m, { property: 'ZQ42E Minus Grove' });
    const rowNeg = await charge(np.card as string, { text: 'ZQ42EX MINUS GROVE' });
    expect((await confirm(sNeg, rowNeg)).status).toBe(200);
    await hold(rowNeg);
    await q`UPDATE transactions SET amount = ${`-${AMOUNT}`}::numeric WHERE id = ${rowNeg}`;
    expect(await pass()).toEqual({ linked: 0, dissolved: 0 });
    expect((await linkRows()).map((l) => [l.stay_id, l.transaction_id, l.source])).toEqual([[sNeg, rowNeg, 'confirmed']]);
    const negUnlink = await unlink(sNeg);
    expect([negUnlink.status, negUnlink.text]).toEqual([400, missing.text]);
    expect(await rejectionRows()).toEqual([]);

    // No text of the held row anywhere: payloads, answers, markup, log lines.
    for (const t of [...payloads, ...heard, ...lines]) expect(t).not.toContain(CANARY);
  }, 120_000);

  it('T42e2c-I5: the payload and the answers parse, carry masked codes and canonical amounts, and no code, number, ledger text or logged data', async () => {
    const CANARY = 'ZQ42ETEXTCANARY';
    const first = await hotel('I5a');
    const second = await hotel('I5b');
    // The same code in two programs: two entries, each with its own row.
    const sameCode = 'ZQ42ESAMECODE01';
    const sA = await stay(first.m, { property: 'ZQ42E Quiet Mesa', code: sameCode });
    const sB = await stay(second.m, { property: 'ZQ42E Rapid Mesa', code: sameCode });
    const rA = await charge(first.card as string, { text: `ZQ42EX QUIET MESA ${CANARY}`, merchant: `${CANARY} merchant`, note: `${CANARY} note` });
    const rB = await charge(second.card as string, { text: `ZQ42EX RAPID MESA ${CANARY}`, merchant: `${CANARY} merchant` });
    const offered = await load();
    expect(schema('LoyaltyStayChargesSchema').safeParse(offered).success).toBe(true);
    const eA = offered.charges.find((e) => e.stayId === sA);
    const eB = offered.charges.find((e) => e.stayId === sB);
    expect([offerIds(eA), offerIds(eB)]).toEqual([[rA], [rB]]);
    expect(eA?.maskedCode).toBe(eB?.maskedCode);
    expect((await pass()).linked).toBe(2);
    const linked = await load();
    expect(schema('LoyaltyStayChargesSchema').safeParse(linked).success).toBe(true);
    expect(linked.charges.map((e) => [e.stayId, e.charge?.transactionId]).sort()).toEqual([[sA, rA], [sB, rB]].sort());
    const answers = [await unlink(sA), await unlink(sB, two), await confirm(sA, rA), await unlink(sA)];
    for (const a of answers) expect(schema('LoyaltyStayChargeResponseSchema').safeParse(a.body).success, a.text).toBe(true);
    payloads.push(JSON.stringify(offered), JSON.stringify(linked));
    for (const e of [...offered.charges, ...linked.charges]) {
      expect(e.maskedCode).toMatch(/^••••[A-Z0-9]{4}$/);
      for (const amount of [e.charge?.amount, ...e.offers.map((o) => o.amount)].filter((x) => x !== undefined)) expect(amount).toMatch(/^[1-9][0-9]*\.[0-9]{2}$/);
    }
    for (const t of [...payloads, ...answers.map((a) => a.text)]) {
      for (const bad of [...codes, NUMBER, 'member_number', 'memberNumber', CANARY, 'merchant']) expect(t).not.toContain(bad);
    }
    // Log lines of the whole file: this module's carry a fixed message and two counts at most.
    const ours = lines.filter((l) => l.includes('"scope":"loyalty-charges"'));
    expect(ours.length).toBeGreaterThan(0);
    for (const l of ours) {
      const parsed = JSON.parse(l) as Record<string, unknown>;
      expect(Object.keys(parsed).filter((k) => !['time', 'level', 'scope', 'message', 'linked', 'dissolved'].includes(k)), l).toEqual([]);
      expect(['charge link refused', 'charge link changed', 'charge match pass done', 'charge match pass failed', 'charge link rollback failed']).toContain(parsed.message);
    }
    for (const l of lines) {
      for (const bad of [...codes, NUMBER, CANARY, 'ZQ42E Card', 'ZQ42E Quiet Mesa', 'ZQ42E Rapid Mesa']) expect(l).not.toContain(bad);
    }
  }, 60_000);

  it('T42e2c-I6: the pass and the three actions write nothing but the two link tables, and never a cash price', async () => {
    const h = await hotel('I6');
    const card = h.card as string;
    await q`INSERT INTO loyalty_instruments (membership_id, kind, description, source) VALUES (${h.m}, 'free_night', 'ZQ42E night', 'typed')`;
    const auto = await stay(h.m, { inDay: -40, outDay: -38, property: 'ZQ42E Auto Fen' });
    await charge(card, { day: -39, text: 'ZQ42EX AUTO FEN' });
    const awardStay = await stay(h.m, { property: 'ZQ42E Award Fen', award: true });
    const awardRow = await charge(card, { text: 'ZQ42EX AWARD FEN' });
    const rejected = await stay(h.m, { inDay: -80, outDay: -78, property: 'ZQ42E Reject Fen' });
    const rejectedRow = await charge(card, { day: -79, text: 'ZQ42EX REJECT FEN' });
    const snapshot = async () => JSON.stringify(await Promise.all([
      q`SELECT to_jsonb(t) AS r FROM transactions t WHERE account_id LIKE 'ZQ42E%' ORDER BY id`,
      q`SELECT to_jsonb(a) AS r FROM accounts a WHERE id LIKE 'ZQ42E%' ORDER BY id`,
      q`SELECT to_jsonb(s) AS r FROM loyalty_stays s ORDER BY id`,
      q`SELECT to_jsonb(s) AS r FROM loyalty_segments s ORDER BY id`,
      q`SELECT to_jsonb(r) AS r FROM loyalty_redemptions r ORDER BY id`,
      q`SELECT to_jsonb(i) AS r FROM loyalty_instruments i ORDER BY id`,
      q`SELECT to_jsonb(m) AS r FROM loyalty_memberships m ORDER BY id`,
      q`SELECT to_jsonb(r) AS r FROM loyalty_inbox_reads r ORDER BY id`,
      q`SELECT to_jsonb(r) AS r FROM loyalty_inbox_booking_reads r ORDER BY id`,
      q`SELECT to_jsonb(r) AS r FROM loyalty_inbox_flight_reads r ORDER BY id`,
    ]));
    const before = await snapshot();
    expect((await reject(rejected, rejectedRow)).status).toBe(200);
    expect((await pass()).linked).toBe(1);
    expect((await confirm(awardStay, awardRow)).status).toBe(200);
    expect((await unlink(auto)).status).toBe(200);
    expect(await pass()).toEqual({ linked: 0, dissolved: 0 });
    expect(await snapshot()).toBe(before);
    // The matched award stay's redemption keeps no price and no source.
    expect((await entryOf(awardStay))?.charge?.transactionId).toBe(awardRow);
    expect(await q`SELECT cash_price, cash_price_source FROM loyalty_redemptions WHERE stay_id = ${awardStay}`).toEqual([{ cash_price: null, cash_price_source: null }]);
  }, 60_000);

  it('T42e2c-I7: the daily hook resolves, links as the pass does, swallows a failure with one fixed line, and runs between the flights read and the digest', async () => {
    const h = await hotel('I7');
    const s = await stay(h.m, { property: 'ZQ42E Hook Marsh' });
    const row = await charge(h.card as string, { text: 'ZQ42EX HOOK MARSH' });
    expect(await daily()).toBeUndefined();
    expect((await entryOf(s))?.charge?.transactionId).toBe(row);
    // A failing database: still resolves, and says one fixed thing.
    const at = lines.length;
    const spy = vi.spyOn(db, 'query').mockRejectedValue(new Error(`ZQ42E boom ${NUMBER}`));
    try {
      await expect(daily()).resolves.toBeUndefined();
    } finally {
      spy.mockRestore();
    }
    const said = lines.slice(at).filter((l) => l.includes('"scope":"loyalty-charges"'));
    expect(said).toHaveLength(1);
    const parsed = JSON.parse(said[0]) as Record<string, unknown>;
    expect(Object.keys(parsed).sort()).toEqual(['level', 'message', 'scope', 'time']);
    expect([parsed.level, parsed.message]).toEqual(['error', 'charge match pass failed']);
    expect(said[0]).not.toContain('boom');
    // The scheduler: one import, one call after the flights read and before the digest.
    const src = readFileSync(new URL('../../../../lib/scheduler.ts', import.meta.url), 'utf8');
    const flights = src.indexOf('await runLoyaltyFlightsDaily();');
    const hook = src.indexOf('await runLoyaltyChargeMatchDaily();');
    const digest = src.indexOf('await runDailyDigest()');
    expect(flights).toBeGreaterThan(0);
    expect(hook).toBeGreaterThan(flights);
    expect(digest).toBeGreaterThan(hook);
    expect(src).toContain("import { runLoyaltyChargeMatchDaily } from './loyaltyChargeMatch';");
    expect(src.split('runLoyaltyChargeMatchDaily(').length - 1).toBe(1);
  }, 60_000);

  it('T42e2c-I8: the newest fifty by check-in then stay id, hasMore exactly beyond fifty, offers and matches interleaved, and nothing for nothing', async () => {
    expect(await load()).toEqual({ charges: [], hasMore: false });
    const h = await hotel('I8');
    // Fifty-one stays, two to a check-in day (so ties go by stay id), each with its own row on the card.
    await q`
      INSERT INTO loyalty_stays (membership_id, program_id, confirmation_code, check_in, check_out, property, state, source, award)
      SELECT m.id, m.program_id, 'ZQ42EL' || lpad(g::text, 4, '0'), CURRENT_DATE - 100 + g / 2, CURRENT_DATE - 99 + g / 2,
             'ZQ42E Lot' || g || ' Wing' || g, 'booked', 'typed', NULL
        FROM loyalty_memberships m, generate_series(1, 51) g WHERE m.id = ${h.m}`;
    await q`
      INSERT INTO transactions (plaid_transaction_id, account_id, date, amount, name)
      SELECT 'zq42e-list-' || g, ${h.card}, CURRENT_DATE - 100 + g / 2, ${AMOUNT}::numeric, 'ZQ42EX LOT' || g || ' WING' || g FROM generate_series(1, 51) g`;
    expect((await pass()).linked).toBe(51);
    const all = await q<{ id: number }>`SELECT id FROM loyalty_stays WHERE membership_id = ${h.m} ORDER BY check_in DESC, id DESC`;
    let p = await load();
    expect(schema('LoyaltyStayChargesSchema').safeParse(p).success).toBe(true);
    expect([p.charges.length, p.hasMore]).toEqual([loyalty.LOYALTY_CHARGES_MAX, true]);
    expect(p.charges.map((e) => e.stayId)).toEqual(all.slice(0, 50).map((r) => r.id));
    await q`DELETE FROM loyalty_stays WHERE id = ${all[50].id}`;
    p = await load();
    expect([p.charges.length, p.hasMore]).toEqual([50, false]);
    await q`DELETE FROM loyalty_stays WHERE id = ${all[49].id}`;
    p = await load();
    expect([p.charges.length, p.hasMore]).toEqual([49, false]);
    // An offered stay (an award, never auto-linked) between matched ones, in the one order.
    const award = await stay(h.m, { inDay: -80, outDay: -79, property: 'ZQ42E Middle Wharf', award: true });
    await charge(h.card as string, { day: -80, text: 'ZQ42EX MIDDLE WHARF' });
    p = await load();
    const at = p.charges.findIndex((e) => e.stayId === award);
    expect(at).toBeGreaterThan(0);
    expect(at).toBeLessThan(p.charges.length - 1);
    expect(p.charges[at].match).toBe('offered');
    expect(schema('LoyaltyStayChargesSchema').safeParse(p).success).toBe(true);
    // Stays with neither a link nor an offer: nothing.
    await clearWorld();
    const bare = await hotel('I8b');
    await stay(bare.m, { property: 'ZQ42E Bare Wharf' });
    await charge(bare.card as string, { text: 'ZQ42EX SOMEWHERE ELSE' });
    expect(await load()).toEqual({ charges: [], hasMore: false });
  }, 60_000);
});
