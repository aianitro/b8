// P8-42g — the expiry findings and the daily push step (T42g-I1 to T42g-I5), against a real Postgres.
//
// TIER 2, collected by `vitest.integration.config.mts` (`app/api/v1/**/*.test.ts`) with the
// scratch-database guard in its setup files. A finding is read only through `loadLoyaltyExpiry()` (or
// the uncapped list the step reads); a notice row may be inserted or deleted raw to stand in for an
// earlier day's run, and tables are read by count or whole row.
//
// EVERY DATE IS POSTGRES'S. A fixture's date is written as an offset from CURRENT_DATE inside the
// INSERT, and every expected date is read back from Postgres (`day`, `lapse`), never from a JS clock.
//
// PUSH IS FAKED. VAPID keys are generated in-process (`installFabricatedVapid`) and `fetch` is a
// recorder that answers 201 (or what a scenario asks for), so every assertion is about which
// endpoints the real send path chose and whether a request carried a body. Endpoints sit under
// `push.example.invalid` and carry `zq42g`; nothing resolves. No model, no mail, no network.
//
// EVERYTHING IS FABRICATED: ZQ42G programs, members and users, member numbers and references built at
// run time, balances of two repeated digits, and a fee row whose figure is a repeated digit too.
//
// CLEANUP: the auth tables through `resetAuth` (whose TRUNCATE … CASCADE also clears the household and
// the membership tables that hang off it), and this file's own programs, accounts, gifts, notices and
// rules in foreign-key order: notices, rules, transfers, stays, segments, instruments, observations,
// memberships, ledger rows, accounts, programs, members, then users and subscriptions.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { NextRequest } from 'next/server';
import db from '@/lib/db';
import { deriveLoyaltyFindings, loadLoyaltyExpiry } from '@/lib/loyaltyAlertStore';
import { runLoyaltyAlertsDaily } from '@/lib/loyaltyAlerts';
import { runDailyJob } from '@/lib/scheduler';
import { loadDigest } from '@/lib/digestRead';
import { LOYALTY_FINDINGS_MAX, LoyaltyExpirySchema, type LoyaltyExpiry } from '@b8/contracts/loyalty';
import { bootstrapOwner, cookie, enrolSecondUser, installFabricatedVapid, resetAuth, type EnrolledUser } from '../auth/secondUserTestKit';
import { POST as rulePOST } from './programs/[id]/inactivity/route';

const H = vi.hoisted(() => ({ order: [] as string[], transports: 0 }));

// The daily job's other steps, so `runDailyJob` runs nothing that needs Plaid, mail or push; the
// alerts step itself is NOT mocked and pushes nothing into `H.order`. `sendWebPush` stays real.
vi.mock('@/lib/sync', async (o) => ({ ...(await o<object>()), runSync: vi.fn(async () => { H.order.push('sync'); return {}; }) }));
vi.mock('@/lib/dailyDigest', async (o) => ({ ...(await o<object>()), runDailyDigest: vi.fn(async () => { H.order.push('digest'); return false; }) }));
vi.mock('@/lib/webPush', async (o) => ({ ...(await o<object>()), sendWebPushIfDelivered: vi.fn(async () => {}) }));
vi.mock('@/lib/categorySuggester', async (o) => ({ ...(await o<object>()), suggestCategories: vi.fn(async () => {}) }));
vi.mock('@/lib/receiptCaptureStore', async (o) => ({ ...(await o<object>()), watchReceipts: vi.fn(async () => {}) }));
vi.mock('@/lib/unspentStore', async (o) => ({ ...(await o<object>()), recordCloses: vi.fn(async () => {}) }));
vi.mock('@/lib/yearEndSnapshots', async (o) => ({ ...(await o<object>()), writeYearEndSnapshot: vi.fn(async () => {}) }));
vi.mock('@/lib/netWorth', async (o) => ({ ...(await o<object>()), writeNetWorthSnapshot: vi.fn(async () => {}) }));
vi.mock('@/lib/giftStore', async (o) => ({ ...(await o<object>()), runGiftSweep: vi.fn(async () => {}) }));
// Any mail transport created while this file runs is counted; the step must create none.
vi.mock('nodemailer', async (o) => {
  const real = await o<typeof import('nodemailer')>();
  return { ...real, createTransport: vi.fn((...args: Parameters<typeof real.createTransport>) => { H.transports++; return real.createTransport(...args); }) };
});

const ORIGIN = 'http://localhost:3000';
const WEB = fileURLToPath(new URL('../../../../', import.meta.url));
const LOCK_NAME = 'b8:loyalty-alerts:notify';
const q = <R extends Record<string, unknown> = Record<string, unknown>>(sql: string, values: unknown[] = []) => db.query<R>(sql, values);

// ─── Logs ──────────────────────────────────────────────────────────────────────────────────────

/** Every line any logger (or anything else) wrote to the console while this file ran. */
const LOGS: string[] = [];
const sinks = ['log', 'info', 'warn', 'error'] as const;
for (const s of sinks) vi.spyOn(console, s).mockImplementation((...args: unknown[]) => { LOGS.push(args.map(String).join(' ')); });

// ─── Users and push ────────────────────────────────────────────────────────────────────────────

let owner: EnrolledUser;
let second: EnrolledUser;
let revokedId: number;
const ENDPOINT = { owner: 'https://push.example.invalid/zq42g-owner', second: 'https://push.example.invalid/zq42g-second', revoked: 'https://push.example.invalid/zq42g-revoked' };

async function subscribe(endpoint: string, userId: number) {
  await q('INSERT INTO web_push_subscriptions (endpoint, user_id) VALUES ($1, $2) ON CONFLICT (endpoint) DO UPDATE SET revoked_at = NULL, last_error = NULL, user_id = EXCLUDED.user_id', [endpoint, userId]);
}
const unsubscribe = (endpoint: string) => q('DELETE FROM web_push_subscriptions WHERE endpoint = $1', [endpoint]);

interface Sent { url: string; body: unknown; method: string | undefined }
/** One step run under a recording `fetch` answering `status`; the requests it made, by endpoint. */
async function run(status = 201, times = 1): Promise<Sent[]> {
  const sent: Sent[] = [];
  vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
    sent.push({ url: String(input), body: init?.body, method: init?.method });
    return new Response(null, { status });
  });
  try {
    await Promise.all(Array.from({ length: times }, () => runLoyaltyAlertsDaily()));
  } finally {
    vi.unstubAllGlobals();
  }
  return sent;
}
const urls = (sent: Sent[]) => sent.map((s) => s.url).sort();

// ─── The world ─────────────────────────────────────────────────────────────────────────────────

let seq = 0;
const next = () => ++seq;

async function clearWorld(): Promise<void> {
  await q('DELETE FROM loyalty_alert_notices');
  await q('DELETE FROM loyalty_inactivity_rules');
  const zq = `(SELECT id FROM loyalty_programs WHERE name LIKE 'ZQ42G%')`;
  await q(`DELETE FROM loyalty_transfers WHERE out_program_id IN ${zq} OR in_program_id IN ${zq}`);
  await q(`DELETE FROM loyalty_stays WHERE program_id IN ${zq}`);
  await q(`DELETE FROM loyalty_segments WHERE program_id IN ${zq}`);
  await q(`DELETE FROM loyalty_instruments WHERE membership_id IN (SELECT id FROM loyalty_memberships WHERE program_id IN ${zq})`);
  await q(`DELETE FROM loyalty_observations WHERE membership_id IN (SELECT id FROM loyalty_memberships WHERE program_id IN ${zq})`);
  await q(`DELETE FROM gift_transactions WHERE gift_id IN (SELECT id FROM gifts WHERE merchant LIKE 'ZQ42G%')`);
  await q(`DELETE FROM gifts WHERE merchant LIKE 'ZQ42G%'`);
  await q(`DELETE FROM loyalty_memberships WHERE program_id IN ${zq}`);
  await q(`DELETE FROM transactions WHERE account_id LIKE 'zq42g%'`);
  await q(`DELETE FROM accounts WHERE id LIKE 'zq42g%'`);
  await q(`DELETE FROM loyalty_programs WHERE name LIKE 'ZQ42G%'`);
  await q(`DELETE FROM household_members WHERE display_name LIKE 'ZQ42G%'`);
}

const program = async (name: string, kind = 'hotel', unit = 'points') =>
  (await q<{ id: number }>('INSERT INTO loyalty_programs (name, kind, default_unit) VALUES ($1, $2, $3) RETURNING id', [name, kind, unit])).rows[0].id;
const member = async (userId: number | null = null) =>
  (await q<{ id: number }>('INSERT INTO household_members (display_name, user_id) VALUES ($1, $2) RETURNING id', [`ZQ42G Member ${next()}`, userId])).rows[0].id;
const membership = async (programId: number, memberId?: number, number: string | null = null) =>
  (await q<{ id: number }>('INSERT INTO loyalty_memberships (member_id, program_id, member_number) VALUES ($1, $2, $3) RETURNING id',
    [memberId ?? (await member()), programId, number])).rows[0].id;
/** A reading `days` from today; same-day readings are ordered by a recorded time one second apart. */
const reading = async (membershipId: number, days: number | string, balance: string, unit = 'points') =>
  q(`INSERT INTO loyalty_observations (membership_id, as_of, balance, unit, source, recorded_at)
     VALUES ($1, ${typeof days === 'number' ? 'CURRENT_DATE + $2::int' : '$2::date'}, $3::numeric, $4, 'typed', NOW() + make_interval(secs => $5))`,
  [membershipId, days, balance, unit, next()]);
async function instrument(membershipId: number, o: { expires?: number | null; used?: number | null; issued?: number | string | null; kind?: string } = {}) {
  const issued = o.issued === undefined || o.issued === null ? 'NULL' : typeof o.issued === 'number' ? `CURRENT_DATE + ${o.issued}` : `'${o.issued}'::date`;
  return (await q<{ id: number }>(
    `INSERT INTO loyalty_instruments (membership_id, kind, description, issued_on, expires_on, used_on, source)
     VALUES ($1, $2, $3, ${issued}, CASE WHEN $4::int IS NULL THEN NULL ELSE CURRENT_DATE + $4::int END,
             CASE WHEN $5::int IS NULL THEN NULL ELSE CURRENT_DATE + $5::int END, 'typed') RETURNING id`,
    [membershipId, o.kind ?? 'free_night', `ZQ42G description ${next()}`, o.expires === undefined ? null : o.expires, o.used ?? null]
  )).rows[0].id;
}
const rule = (programId: number, months: number) =>
  q('INSERT INTO loyalty_inactivity_rules (program_id, months) VALUES ($1, $2) ON CONFLICT (program_id) DO UPDATE SET months = EXCLUDED.months', [programId, months]);
/** A date `daysAhead` from today minus `months` months, as Postgres computes it: an anchor whose lapse falls near `daysAhead`. */
const anchorFor = async (daysAhead: number, months: number) =>
  (await q<{ d: string }>('SELECT (CURRENT_DATE + $1::int - make_interval(months => $2))::date::text AS d', [daysAhead, months])).rows[0].d;
const shift = async (date: string, days: number) => (await q<{ d: string }>('SELECT ($1::date + $2::int)::text AS d', [date, days])).rows[0].d;
const day = async (n: number) => (await q<{ d: string }>('SELECT (CURRENT_DATE + $1::int)::text AS d', [n])).rows[0].d;
/** The lapse date and day count Postgres gives `anchor` plus `months`. */
const lapse = async (anchor: string, months: number) =>
  (await q<{ due: string; left: number }>(
    'SELECT x.due::text AS due, (x.due - CURRENT_DATE) AS left FROM (SELECT ($1::date + make_interval(months => $2))::date AS due) x', [anchor, months]
  )).rows[0];
async function stay(membershipId: number, programId: number, checkOut: string, state = 'booked') {
  await q(`INSERT INTO loyalty_stays (membership_id, program_id, confirmation_code, check_in, check_out, state, source)
           VALUES ($1, $2, $3, $4::date - 2, $4::date, $5, 'typed')`, [membershipId, programId, `ZQG${next()}`, checkOut, state]);
}
async function segment(membershipId: number, programId: number, date: string, state = 'booked') {
  await q(`INSERT INTO loyalty_segments (membership_id, program_id, confirmation_code, flight_date, origin, destination, carrier, flight_number, state, source)
           VALUES ($1, $2, $3, $4::date, 'ZQA', 'ZQB', 'ZQ', '1', $5, 'typed')`, [membershipId, programId, `ZQG${next()}`, date, state]);
}
/** One transfer side of `membershipId`, typed or from mail, optionally dismissed (a one-sided transfer). */
async function transferSide(side: 'out' | 'in', membershipId: number, programId: number, date: string, o: { source?: 'typed' | 'email'; dismissed?: boolean; reference?: string } = {}) {
  const source = o.source ?? 'typed';
  const key = source === 'email' ? randomBytes(32).toString('hex') : null;
  await q(`INSERT INTO loyalty_transfers (${side}_program_id, ${side}_membership_id, ${side}_amount, ${side}_date, ${side}_source, ${side}_evidence_key, ${side}_reference, dismissed)
           VALUES ($1, $2, '11', $3::date, $4, $5, $6, $7)`, [programId, membershipId, date, source, key, source === 'email' ? (o.reference ?? null) : null, o.dismissed ?? false]);
}

/** A credit card account linked to `membershipId` with a free-night benefit of `window` days. */
async function linkCard(membershipId: number, window = 30): Promise<string> {
  const id = `zq42g_card_${next()}`;
  await q(`INSERT INTO accounts (id, name, type) VALUES ($1, $2, 'credit')`, [id, `ZQ42G card ${seq}`]);
  await q(`UPDATE loyalty_memberships SET card_account_id = $2, benefit_kind = 'free_night', benefit_description = 'ZQ42G night', benefit_window_days = $3 WHERE id = $1`,
    [membershipId, id, window]);
  return id;
}
/** An annual fee row on `card`, posted `days` from today. Returns its id. */
const fee = async (card: string, days: number) =>
  (await q<{ id: number }>(`INSERT INTO transactions (plaid_transaction_id, account_id, date, amount, name) VALUES ($1, $2, CURRENT_DATE + $3::int, 11, 'ZQ42G ANNUAL FEE') RETURNING id`,
    [`zq42g-tx-${next()}`, card, days])).rows[0].id;

const notices = async () =>
  (await q<{ kind: string; subject: number; due: string; threshold: number; recipient: number }>(
    `SELECT kind, subject_id AS subject, due_on::text AS due, threshold, recipient_user_id AS recipient FROM loyalty_alert_notices
      ORDER BY kind, subject_id, due_on, threshold DESC, recipient_user_id`
  )).rows;
const rawNotice = (kind: string, subject: number, due: string, threshold: number, recipient: number) =>
  q('INSERT INTO loyalty_alert_notices (kind, subject_id, due_on, threshold, recipient_user_id) VALUES ($1, $2, $3::date, $4, $5)', [kind, subject, due, threshold, recipient]);

const findingOf = (p: LoyaltyExpiry, kind: string, membershipId: number) => p.findings.filter((f) => f.kind === kind && f.membershipId === membershipId);

beforeAll(async () => {
  await resetAuth();
  await clearWorld();
  owner = await bootstrapOwner();
  second = await enrolSecondUser(owner.token);
  await q(`UPDATE users SET display_name = 'ZQ42G Owner' WHERE id = $1`, [owner.userId]);
  await q(`UPDATE users SET display_name = 'ZQ42G Second' WHERE id = $1`, [second.userId]);
  revokedId = (await q<{ id: number }>(`INSERT INTO users (display_name, revoked_at) VALUES ('ZQ42G Revoked', NOW()) RETURNING id`)).rows[0].id;
}, 60_000);

afterAll(async () => {
  vi.unstubAllGlobals();
  await clearWorld();
  await q(`DELETE FROM web_push_subscriptions WHERE endpoint LIKE '%zq42g%'`);
  await resetAuth();
  delete process.env.VAPID_PRIVATE_KEY;
  delete process.env.VAPID_PUBLIC_KEY;
  delete process.env.VAPID_SUBJECT;
  vi.restoreAllMocks();
});

describe('P8-42g expiry findings and the daily push step', () => {
  it('T42g-I1: instrument expiry inside the window, the order and the cap, and a payload with nothing private', async () => {
    await clearWorld();
    expect(await loadLoyaltyExpiry()).toEqual({ findings: [], hasMore: false, rules: [] });

    const hotels = await program('ZQ42G Hotels');
    const NUMBER = ['ZQ42G', 'NUM', 'Q'.repeat(4)].join('-');
    const memberName = `ZQ42G Canary ${'K'.repeat(3)}`;
    const holder = (await q<{ id: number }>('INSERT INTO household_members (display_name) VALUES ($1) RETURNING id', [memberName])).rows[0].id;
    const m = await membership(hotels, holder, NUMBER);
    await reading(m, -3, '77');
    const REFERENCE = ['ZQ42G', 'REF', 'W'.repeat(4)].join('-');
    await transferSide('in', m, hotels, await day(-3), { source: 'email', reference: REFERENCE });
    const at = async (d: number | null, extra: { used?: number; kind?: string } = {}) => instrument(m, { expires: d, ...extra });
    const i0 = await at(0);
    const i1 = await at(1, { kind: 'companion_fare' });
    const i30 = await at(30, { kind: 'travel_credit' });
    const i60 = await at(60, { kind: 'other' });
    await at(61);
    await at(-1);
    await at(null);
    await at(10, { used: -1 });
    const empty = await membership(hotels);
    await reading(empty, -3, '0');
    const iz = await at(15);
    await q('UPDATE loyalty_instruments SET membership_id = $1 WHERE id = $2', [empty, iz]);

    const p = await loadLoyaltyExpiry();
    expect(LoyaltyExpirySchema.safeParse(p).success).toBe(true);
    expect(p.findings.map((f) => [f.instrumentId, f.daysLeft])).toEqual([[i0, 0], [i1, 1], [iz, 15], [i30, 30], [i60, 60]]);
    for (const f of p.findings) {
      expect(f.kind).toBe('instrument_expiry');
      expect(f.programId).toBe(hotels);
      expect(f.description).toMatch(/^ZQ42G description /);
      expect(f.lastActivityOn).toBeNull();
    }
    expect(p.findings[3].dueOn).toBe(await day(30));
    expect(p.hasMore).toBe(false);
    const text = JSON.stringify(p);
    for (const canary of [NUMBER, memberName, REFERENCE, 'ZQ42G Hotels']) expect(text).not.toContain(canary);
    expect(text).not.toMatch(/"(balance|memberNumber|amount|reference|name|displayName)"/);
    expect(JSON.stringify(await loadLoyaltyExpiry())).toBe(text);

    // Re-dated: the due date and the count move. Used: gone.
    await q('UPDATE loyalty_instruments SET expires_on = CURRENT_DATE + 3 WHERE id = $1', [i30]);
    const redated = (await loadLoyaltyExpiry()).findings.find((f) => f.instrumentId === i30);
    expect([redated?.daysLeft, redated?.dueOn]).toEqual([3, await day(3)]);
    await q('UPDATE loyalty_instruments SET used_on = CURRENT_DATE WHERE id = $1', [i30]);
    expect((await loadLoyaltyExpiry()).findings.map((f) => f.instrumentId)).not.toContain(i30);

    // The cap: fifty-one findings give the soonest fifty and hasMore; fifty give all and no more.
    for (let k = 0; k < 47; k++) await at(40);
    const full = await loadLoyaltyExpiry();
    expect(full.findings).toHaveLength(50);
    expect(full.hasMore).toBe(true);
    expect(full.findings.slice(0, 3).map((f) => f.instrumentId)).toEqual([i0, i1, iz]);
    expect(full.findings.map((f) => f.instrumentId)).not.toContain(i60);
    expect(LoyaltyExpirySchema.safeParse(full).success).toBe(true);
    expect((await deriveLoyaltyFindings()).length).toBe(51);
    // Ties (forty days) break by subject id.
    const forties = full.findings.filter((f) => f.daysLeft === 40).map((f) => f.instrumentId ?? 0);
    expect(forties).toEqual([...forties].sort((a, b) => a - b));
    await q('DELETE FROM loyalty_instruments WHERE id = $1', [i60]);
    const exact = await loadLoyaltyExpiry();
    expect([exact.findings.length, exact.hasMore]).toEqual([50, false]);
  });

  it('T42g-I2: inactivity — the rule, a positive reading, every anchor and every exclusion', async () => {
    await clearWorld();
    const air = await program('ZQ42G Air', 'airline', 'miles');
    const free = await program('ZQ42G Bank Points', 'card_currency', 'points');
    const MONTHS = 12;
    await rule(air, MONTHS);
    const base = await anchorFor(10, MONTHS);
    const later = await shift(base, 5);

    /** A membership of the airline with one positive reading on `base` (the fallback anchor). */
    const fresh = async (programId = air) => { const id = await membership(programId); await reading(id, base, '22', 'miles'); return id; };
    const cases: { id: number; anchor: string | null; what: string }[] = [];
    const expectAnchor = (id: number, anchor: string | null, what: string) => cases.push({ id, anchor, what });

    // The window: lapse 0, 30 and 60 days ahead are findings; 61 ahead and already past are not.
    for (const ahead of [0, 30, 60, 61, -1]) {
      const id = await membership(air);
      const a = await anchorFor(ahead, MONTHS);
      await reading(id, a, '33', 'miles');
      const { left } = await lapse(a, MONTHS);
      expectAnchor(id, left >= 0 && left <= 60 ? a : null, `lapse ${ahead} days ahead`);
    }
    // Nothing to lapse: a zero reading, a zero after a positive one, no reading at all (with activity).
    const zero = await membership(air); await reading(zero, base, '0', 'miles'); expectAnchor(zero, null, 'a zero reading');
    const toZero = await membership(air); await reading(toZero, base, '22', 'miles'); await reading(toZero, later, '0', 'miles'); expectAnchor(toZero, null, 'a reading gone to zero');
    const none = await membership(air); await stay(none, air, later); expectAnchor(none, null, 'no reading');
    // No rule on the program: no inactivity finding.
    const unruled = await fresh(free); expectAnchor(unruled, null, 'no rule');

    // Each anchor that counts.
    const fallback = await fresh(); expectAnchor(fallback, base, 'the earliest reading');
    const s = await fresh(); await stay(s, air, later); expectAnchor(s, later, 'a booked stay');
    const g = await fresh(); await segment(g, air, later); expectAnchor(g, later, 'a booked flight');
    for (const [side, source] of [['out', 'typed'], ['in', 'typed'], ['out', 'email'], ['in', 'email']] as const) {
      const t = await fresh(); await transferSide(side, t, air, later, { source }); expectAnchor(t, later, `a ${source} ${side} transfer`);
    }
    const change = await membership(air);
    await reading(change, base, '22', 'miles'); await reading(change, later, '22', 'miles'); await reading(change, await shift(base, 8), '33', 'miles');
    expectAnchor(change, later, 'a change, dated at the earlier reading');

    // Each exclusion: the fallback stands, never the excluded date.
    const cs = await fresh(); await stay(cs, air, later, 'cancelled'); expectAnchor(cs, base, 'a cancelled stay');
    const cg = await fresh(); await segment(cg, air, later, 'cancelled'); expectAnchor(cg, base, 'a cancelled flight');
    const fs = await fresh(); await stay(fs, air, await day(3)); expectAnchor(fs, base, 'a future stay');
    const fg = await fresh(); await segment(fg, air, await day(3)); expectAnchor(fg, base, 'a future flight');
    const dt = await fresh(); await transferSide('out', dt, air, later, { dismissed: true }); expectAnchor(dt, base, 'a dismissed transfer');
    const rp = await membership(air);
    await reading(rp, base, '11', 'miles'); await reading(rp, await shift(base, 3), '22', 'miles'); await reading(rp, later, '22', 'miles');
    expectAnchor(rp, base, 'a repeated reading (the change before it counts, at its earlier date)');
    // A1.2: the same digits under a different unit are a relabel, not activity (D2 is a balance change only).
    // Three readings, because a change is dated at its earlier reading: a relabel between the second and
    // the third would wrongly date activity at the second, which differs from the fallback.
    const ru = await fresh(); await reading(ru, await shift(base, 3), '22', 'miles'); await reading(ru, later, '22', 'points');
    expectAnchor(ru, base, 'equal digits with a changed unit');
    const ins = await fresh(); await instrument(ins, { issued: later, used: -1 }); expectAnchor(ins, base, 'an instrument issue or use date');
    // Another membership of the same program moving does not move this one; that one is its own finding.
    const mine = await fresh(); expectAnchor(mine, base, 'another membership read');
    const other = await membership(air); await reading(other, base, '11', 'miles'); await reading(other, later, '22', 'miles');
    expectAnchor(other, base, 'the other membership, changed after its first reading');

    const p = await loadLoyaltyExpiry();
    expect(LoyaltyExpirySchema.safeParse(p).success).toBe(true);
    expect(p.rules).toEqual([{ programId: air, months: MONTHS }]);
    for (const c of cases) {
      const found = findingOf(p, 'inactivity', c.id);
      if (c.anchor === null) { expect(found, c.what).toEqual([]); continue; }
      expect(found, c.what).toHaveLength(1);
      const want = await lapse(c.anchor, MONTHS);
      expect([found[0].lastActivityOn, found[0].dueOn, found[0].daysLeft], c.what).toEqual([c.anchor, want.due, want.left]);
      expect(found[0].programId).toBe(air);
      expect([found[0].instrumentId, found[0].description]).toEqual([null, null]);
    }
    // The order is by days left throughout.
    const lefts = p.findings.map((f) => f.daysLeft ?? 0);
    expect(lefts).toEqual([...lefts].sort((a, b) => a - b));

    // Changing the months moves the due date.
    await rule(air, MONTHS + 1);
    const moved = findingOf(await loadLoyaltyExpiry(), 'inactivity', fallback)[0];
    expect(moved?.dueOn).toBe((await lapse(base, MONTHS + 1)).due);
    await q('DELETE FROM loyalty_inactivity_rules WHERE program_id = $1', [air]);
    expect((await loadLoyaltyExpiry()).findings.filter((f) => f.kind === 'inactivity')).toEqual([]);
  });

  it('T42g-I3: a missing certificate comes from the fee watch, keeps the gift rule, and carries no fee', async () => {
    await clearWorld();
    const hotels = await program('ZQ42G Hotels');
    const missingOf = async (id: number) => findingOf(await loadLoyaltyExpiry(), 'certificate_missing', id);

    // Overdue: fee a hundred days ago, a thirty-day window.
    const m = await membership(hotels);
    const card = await linkCard(m);
    await fee(card, -100);
    const first = await missingOf(m);
    expect(first).toEqual([{ kind: 'certificate_missing', programId: hotels, membershipId: m, instrumentId: null, daysLeft: null, dueOn: await day(-70), lastActivityOn: null, description: null }]);
    // The certificate arrives: gone. The next fee, after it: back, with the new expected-by date.
    await instrument(m, { issued: -60, kind: 'free_night' });
    expect(await missingOf(m)).toEqual([]);
    await fee(card, -45);
    expect((await missingOf(m)).map((f) => f.dueOn)).toEqual([await day(-15)]);

    // awaiting, received and no fee seen give none.
    const awaiting = await membership(hotels); await fee(await linkCard(awaiting), -5);
    const received = await membership(hotels); await fee(await linkCard(received), -100); await instrument(received, { issued: -90 });
    const noFee = await membership(hotels); await linkCard(noFee);
    for (const id of [awaiting, received, noFee]) expect(await missingOf(id)).toEqual([]);

    // A fee row held by an unrevealed gift is no fee for anyone.
    const held = await membership(hotels);
    const heldRow = await fee(await linkCard(held), -100);
    const gift = (await q<{ id: number }>(
      `INSERT INTO gifts (giver_user_id, recipient_user_id, merchant, window_start, window_end, reveal_date, state)
       VALUES ($1, $2, 'ZQ42G GIFT', CURRENT_DATE - 110, CURRENT_DATE - 90, CURRENT_DATE + 30, 'matched') RETURNING id`,
      [second.userId, owner.userId]
    )).rows[0].id;
    await q('INSERT INTO gift_transactions (transaction_id, gift_id, prior_mapped_category, prior_rule_applied) VALUES ($1, $2, NULL, FALSE)', [heldRow, gift]);
    expect(await missingOf(held)).toEqual([]);
    await q('UPDATE gifts SET reveal_date = CURRENT_DATE - 1 WHERE id = $1', [gift]);
    expect((await missingOf(held)).map((f) => f.dueOn)).toEqual([await day(-70)]);
    await q('UPDATE gifts SET reveal_date = CURRENT_DATE + 30 WHERE id = $1', [gift]);

    // No fee date, amount, name or account in the payload.
    const text = JSON.stringify(await loadLoyaltyExpiry());
    for (const canary of [await day(-100), await day(-45), 'ZQ42G ANNUAL', 'ZQ42G card', 'zq42g_card', 'ZQ42G night']) expect(text).not.toContain(canary);
    expect(text).not.toMatch(/"(amount|feeDate|cardAccountId)"/);
  });

  it('T42g-I4: thresholds, routing to every active user, per-recipient dedupe, delivery gating and retention', async () => {
    await clearWorld();
    installFabricatedVapid();
    const O = owner.userId;
    const S = second.userId;
    for (const [e, u] of [[ENDPOINT.owner, O], [ENDPOINT.second, S], [ENDPOINT.revoked, revokedId]] as const) await subscribe(e, u);
    const hotels = await program('ZQ42G Hotels');
    const A = await membership(hotels, await member(O));
    const B = await membership(hotels, await member(S));
    const C = await membership(hotels, await member(null));
    const both = [ENDPOINT.owner, ENDPOINT.second].sort();
    const reset = async () => { await q(`DELETE FROM loyalty_instruments WHERE membership_id = ANY($1::int[])`, [[A, B, C]]); await q('DELETE FROM loyalty_alert_notices'); };
    const noBodies = (sent: Sent[]) => { for (const s of sent) { expect(s.body ?? null).toBeNull(); expect(s.method).toBe('POST'); } };

    // No findings: no request.
    expect(await run()).toEqual([]);

    // Three findings at twenty days: two requests, one per active user, none to the revoked one.
    const ia = await instrument(A, { expires: 20 });
    const ib = await instrument(B, { expires: 20 });
    const ic = await instrument(C, { expires: 20 });
    const first = await run();
    expect(urls(first)).toEqual(both);
    noBodies(first);
    const due20 = await day(20);
    const n1 = await notices();
    expect(n1).toHaveLength(6);
    for (const n of n1) expect([n.kind, n.due, n.threshold]).toEqual(['instrument_expiry', due20, 30]);
    // Routing does not follow the holder: B's finding reached O, A's and C's reached S.
    expect(n1.filter((n) => n.subject === ib && n.recipient === O)).toHaveLength(1);
    expect(n1.filter((n) => n.subject === ia && n.recipient === S)).toHaveLength(1);
    expect(n1.filter((n) => n.subject === ic && n.recipient === S)).toHaveLength(1);
    expect(n1.filter((n) => n.recipient === revokedId)).toEqual([]);
    // The same run again: nothing.
    expect(await run()).toEqual([]);
    expect(await notices()).toEqual(n1);

    // Forty-five days: a finding, but nothing crossed: nothing sent, nothing recorded.
    await reset();
    await instrument(A, { expires: 45 });
    expect(await run()).toEqual([]);
    expect(await notices()).toEqual([]);

    // Seven days with the thirty already told to both: one ping each, the seven recorded only.
    await reset();
    const i7 = await instrument(A, { expires: 7 });
    const due7 = await day(7);
    await rawNotice('instrument_expiry', i7, due7, 30, O);
    await rawNotice('instrument_expiry', i7, due7, 30, S);
    expect(urls(await run())).toEqual(both);
    expect((await notices()).filter((n) => n.threshold === 7).map((n) => n.recipient).sort()).toEqual([O, S].sort());
    expect(await notices()).toHaveLength(4);

    // First seen at five days: both thresholds at once, one ping each.
    await reset();
    const i5 = await instrument(A, { expires: 5 });
    const five = await run();
    expect(urls(five)).toEqual(both);
    expect((await notices()).map((n) => [n.subject, n.threshold, n.recipient])).toEqual([[i5, 30, O], [i5, 30, S], [i5, 7, O], [i5, 7, S]]);
    // Re-dated: re-armed. Then unchanged: quiet.
    await q('UPDATE loyalty_instruments SET expires_on = CURRENT_DATE + 6 WHERE id = $1', [i5]);
    expect(urls(await run())).toEqual(both);
    expect(await run()).toEqual([]);

    // New activity re-arms an inactivity finding; a rule change re-arms where an earlier rule's due date was told.
    await reset();
    const MONTHS = 12;
    const anchor = await anchorFor(5, MONTHS);
    await reading(A, anchor, '22');
    await rule(hotels, MONTHS + 1);
    const d13 = (await lapse(anchor, MONTHS + 1)).due;
    // An earlier day's run told both users about the thirteen-month due date.
    for (const u of [O, S]) for (const t of [30, 7]) await rawNotice('inactivity', A, d13, t, u);
    expect(await run()).toEqual([]);
    await rule(hotels, MONTHS);
    expect(urls(await run())).toEqual(both);
    await rule(hotels, MONTHS);
    expect(await run()).toEqual([]);
    await stay(A, hotels, await shift(anchor, 10));
    expect(urls(await run())).toEqual(both);
    expect(await run()).toEqual([]);
    await q('DELETE FROM loyalty_inactivity_rules');
    await q('DELETE FROM loyalty_stays WHERE membership_id = $1', [A]);
    await q('DELETE FROM loyalty_observations WHERE membership_id = $1', [A]);

    // A missing certificate pings once per expected-by date per recipient (threshold 0).
    await reset();
    const card = await linkCard(B);
    await fee(card, -40);
    expect(urls(await run())).toEqual(both);
    const due10 = await day(-10);
    expect((await notices()).map((n) => [n.kind, n.subject, n.due, n.threshold, n.recipient])).toEqual([
      ['certificate_missing', B, due10, 0, O], ['certificate_missing', B, due10, 0, S],
    ]);
    expect(await run()).toEqual([]);

    // A0: a missing certificate's notices older than thirty days are kept while the finding lives, and
    // nothing is sent; a dated notice thirty-one days past with no live finding is removed, a younger kept.
    await reset();
    await q('DELETE FROM transactions WHERE account_id = $1', [card]);
    await fee(card, -80);
    const due50 = await day(-50);
    expect(findingOf(await loadLoyaltyExpiry(), 'certificate_missing', B).map((f) => f.dueOn)).toEqual([due50]);
    await rawNotice('certificate_missing', B, due50, 0, O);
    await rawNotice('certificate_missing', B, due50, 0, S);
    const gone = 2 ** 30;
    await rawNotice('instrument_expiry', gone, await day(-31), 30, O);
    await rawNotice('instrument_expiry', gone - 1, await day(-30), 30, O);
    expect(await run()).toEqual([]);
    const kept = await notices();
    expect(kept.map((n) => [n.kind, n.subject, n.recipient])).toEqual([
      ['certificate_missing', B, O], ['certificate_missing', B, S], ['instrument_expiry', gone - 1, O],
    ]);

    // A1.1: the step reads the uncapped derivation. A full cap of findings at one day, all already told,
    // pushes a dated finding at twenty-five days and the still-missing certificate past the display cap:
    // the dated one is still announced to both users, and the old certificate notices are neither
    // re-pinged nor deleted (retention must see that finding as live). Seeded in bulk so the test stays fast.
    const fillers = (await q<{ id: number }>(
      `INSERT INTO loyalty_instruments (membership_id, kind, description, expires_on, source)
       SELECT $1, 'free_night', 'ZQ42G filler ' || g, CURRENT_DATE + 1, 'typed' FROM generate_series(1, $2::int) g RETURNING id`,
      [C, LOYALTY_FINDINGS_MAX]
    )).rows.map((r) => r.id);
    await q(`INSERT INTO loyalty_alert_notices (kind, subject_id, due_on, threshold, recipient_user_id)
             SELECT 'instrument_expiry', i, CURRENT_DATE + 1, t, u
               FROM unnest($1::int[]) i, unnest(ARRAY[30, 7]) t, unnest($2::int[]) u`, [fillers, [O, S]]);
    const late = await instrument(C, { expires: 25 });
    const capped = await loadLoyaltyExpiry();
    expect(capped.hasMore).toBe(true);
    expect(capped.findings).toHaveLength(LOYALTY_FINDINGS_MAX);
    expect(capped.findings.some((f) => f.instrumentId === late)).toBe(false);
    expect(findingOf(capped, 'certificate_missing', B)).toEqual([]);
    const beyond = await notices();
    expect(urls(await run())).toEqual(both);
    const afterBeyond = await notices();
    expect(afterBeyond.filter((n) => n.subject === late).map((n) => [n.kind, n.due, n.threshold, n.recipient]))
      .toEqual([['instrument_expiry', await day(25), 30, O], ['instrument_expiry', await day(25), 30, S]]);
    expect(afterBeyond.filter((n) => n.subject !== late)).toEqual(beyond);
    expect(afterBeyond.filter((n) => n.kind === 'certificate_missing').map((n) => [n.subject, n.due, n.recipient]))
      .toEqual([[B, due50, O], [B, due50, S]]);
    expect(await run()).toEqual([]);
    await q('DELETE FROM transactions WHERE account_id = $1', [card]);
    await q('UPDATE loyalty_memberships SET card_account_id = NULL WHERE id = $1', [B]);

    // Per-recipient gating: S has no subscription. O is pinged and recorded, S gets nothing recorded.
    await reset();
    await unsubscribe(ENDPOINT.second);
    const g = await instrument(C, { expires: 20 });
    expect(urls(await run())).toEqual([ENDPOINT.owner]);
    expect((await notices()).map((n) => n.recipient)).toEqual([O]);
    await subscribe(ENDPOINT.second, S);
    expect(urls(await run())).toEqual([ENDPOINT.second]);
    expect((await notices()).map((n) => [n.subject, n.recipient])).toEqual([[g, O], [g, S]]);

    // A refused push and a missing key record nothing.
    await reset();
    await instrument(C, { expires: 20 });
    expect(urls(await run(400))).toEqual(both);
    expect(await notices()).toEqual([]);
    await q(`UPDATE web_push_subscriptions SET last_error = NULL WHERE endpoint LIKE '%zq42g%'`);
    const key = process.env.VAPID_PRIVATE_KEY;
    delete process.env.VAPID_PRIVATE_KEY;
    expect(await run()).toEqual([]);
    expect(await notices()).toEqual([]);
    process.env.VAPID_PRIVATE_KEY = key;

    // Two simultaneous runs: one ping per recipient.
    expect(urls(await run(201, 2))).toEqual(both);
    expect(await notices()).toHaveLength(2);

    // Revoking S after a notice keeps S's rows and sends S nothing further.
    await q('UPDATE users SET revoked_at = NOW() WHERE id = $1', [S]);
    await instrument(A, { expires: 3 });
    expect(urls(await run())).toEqual([ENDPOINT.owner]);
    const afterRevoke = await notices();
    expect(afterRevoke.filter((n) => n.recipient === S)).toHaveLength(1);
    expect(afterRevoke.filter((n) => n.recipient === revokedId)).toEqual([]);
    await q('UPDATE users SET revoked_at = NULL WHERE id = $1', [S]);

    await reset();
    await q('DELETE FROM loyalty_alert_notices');
  });

  it('T42g-I5: only the two tables are written, nothing private is logged, the step never rejects, and the digest is untouched', async () => {
    await clearWorld();
    installFabricatedVapid();
    for (const [e, u] of [[ENDPOINT.owner, owner.userId], [ENDPOINT.second, second.userId]] as const) await subscribe(e, u);
    const hotels = await program('ZQ42G Hotels');
    const air = await program('ZQ42G Air', 'airline', 'miles');
    const NUMBER = ['ZQ42G', 'I5', 'Z'.repeat(4)].join('-');
    const m = await membership(hotels, await member(owner.userId), NUMBER);
    const n = await membership(air);
    await reading(m, -40, '11');
    await reading(n, await anchorFor(5, 12), '22', 'miles');
    await rule(air, 12);
    await instrument(m, { expires: 5 });
    await stay(m, hotels, await day(-40));
    await segment(n, air, await day(-300));
    await transferSide('out', n, air, await day(-50));
    const card = await linkCard(m);
    await fee(card, -100);

    // Whole-row checksums of every table the step, the route and the loader must not write.
    const inboxTables = (await q<{ t: string }>(`SELECT table_name AS t FROM information_schema.tables WHERE table_schema = 'public' AND table_name LIKE 'loyalty_inbox%' ORDER BY 1`)).rows.map((r) => r.t);
    const TABLES = ['accounts', 'transactions', 'loyalty_observations', 'loyalty_instruments', 'loyalty_memberships', 'loyalty_programs', 'loyalty_stays',
      'loyalty_segments', 'loyalty_redemptions', 'loyalty_transfers', 'users', 'household_members', 'alert_sends', ...inboxTables];
    const sums = async () => {
      const out: Record<string, string> = {};
      for (const t of TABLES) out[t] = (await q<{ s: string }>(`SELECT md5(coalesce(string_agg(x::text, '|' ORDER BY x::text), '')) AS s FROM ${t} x`)).rows[0].s;
      out.subscriptions = (await q<{ s: string }>(`SELECT md5(coalesce(string_agg(endpoint || ':' || coalesce(label, '') || ':' || user_id || ':' || created_at, '|' ORDER BY endpoint), '')) AS s FROM web_push_subscriptions`)).rows[0].s;
      return out;
    };
    const before = await sums();
    const sent = await run();
    expect(urls(sent)).toEqual([ENDPOINT.owner, ENDPOINT.second].sort());
    for (const s of sent) for (const canary of [NUMBER, 'ZQ42G']) expect(JSON.stringify(s)).not.toContain(canary);
    expect((await notices()).length).toBeGreaterThan(0);
    const noticeCols = (await q<{ c: string }>(`SELECT column_name AS c FROM information_schema.columns WHERE table_name = 'loyalty_alert_notices' ORDER BY ordinal_position`)).rows.map((r) => r.c);
    expect(noticeCols).toEqual(['id', 'kind', 'subject_id', 'due_on', 'threshold', 'recipient_user_id', 'notified_on']);
    const req = (body: unknown, token = owner.token) => new NextRequest(`${ORIGIN}/api/v1/loyalty/programs/${hotels}/inactivity`, {
      method: 'POST', headers: { host: 'localhost:3000', 'content-type': 'application/json', ...cookie(token) }, body: JSON.stringify(body),
    });
    const ctx = { params: Promise.resolve({ id: String(hotels) }) };
    expect((await rulePOST(req({ months: 24 }), ctx)).status).toBe(200);
    expect((await rulePOST(req({ months: null }), ctx)).status).toBe(200);
    expect(await sums()).toEqual(before);

    // The step resolves undefined when the database fails, the push service throws, or the lock is held.
    const connect = vi.spyOn(db, 'connect').mockRejectedValueOnce(new Error('ZQ42G connect down') as never);
    await expect(runLoyaltyAlertsDaily()).resolves.toBeUndefined();
    connect.mockRestore();
    await q('DELETE FROM loyalty_alert_notices');
    const query = vi.spyOn(db, 'query').mockRejectedValue(new Error('ZQ42G query down') as never);
    try {
      await expect(runLoyaltyAlertsDaily()).resolves.toBeUndefined();
    } finally {
      query.mockRestore();
    }
    expect(await notices()).toEqual([]);
    vi.stubGlobal('fetch', async () => { throw new Error('ZQ42G push down'); });
    try {
      await expect(runLoyaltyAlertsDaily()).resolves.toBeUndefined();
    } finally {
      vi.unstubAllGlobals();
    }
    expect(await notices()).toEqual([]);
    const holder = await db.connect();
    try {
      await holder.query('SELECT pg_advisory_lock(hashtext($1))', [LOCK_NAME]);
      expect(await run()).toEqual([]);
      expect(await notices()).toEqual([]);
    } finally {
      await holder.query('SELECT pg_advisory_unlock(hashtext($1))', [LOCK_NAME]);
      holder.release();
    }
    // Free again: the same pending findings are announced.
    expect(urls(await run())).toEqual([ENDPOINT.owner, ENDPOINT.second].sort());

    // The scheduler calls the step once, after the charge pass and before the digest.
    const sched = readFileSync(`${WEB}lib/scheduler.ts`, 'utf8');
    const at = (s: string) => sched.indexOf(s);
    expect(sched.split('await runLoyaltyAlertsDaily();').length - 1).toBe(1);
    expect(at('await runLoyaltyChargeMatchDaily();')).toBeLessThan(at('await runLoyaltyAlertsDaily();'));
    expect(at('await runLoyaltyAlertsDaily();')).toBeLessThan(at('await runDailyDigest()'));
    // The real daily job, with the digest mocked: it resolves, the digest ran, the order is unchanged.
    await q('DELETE FROM loyalty_alert_notices');
    H.order.length = 0;
    const logged = LOGS.length;
    await expect(runDailyJob()).resolves.toBeUndefined();
    expect(H.order).toEqual(['sync', 'sync', 'digest']);
    expect(LOGS.slice(logged).some((l) => l.includes('"scope":"loyalty-alerts"') && l.includes('loyalty alerts pass done'))).toBe(true);
    expect(H.transports).toBe(0);

    // The digest read for one fixed instant is the same with findings as with empty loyalty tables.
    const NOW = new Date(Date.UTC(2026, 10, 15, 12));
    const withFindings = await loadDigest(NOW);
    expect((await loadLoyaltyExpiry()).findings.length).toBeGreaterThan(0);
    // Empty the loyalty tables only; the ledger rows (the fee included) stay, so only loyalty differs.
    const zq = `(SELECT id FROM loyalty_programs WHERE name LIKE 'ZQ42G%')`;
    await q('DELETE FROM loyalty_alert_notices');
    await q('DELETE FROM loyalty_inactivity_rules');
    await q(`DELETE FROM loyalty_transfers WHERE out_program_id IN ${zq} OR in_program_id IN ${zq}`);
    await q(`DELETE FROM loyalty_stays WHERE program_id IN ${zq}`);
    await q(`DELETE FROM loyalty_segments WHERE program_id IN ${zq}`);
    await q(`DELETE FROM loyalty_instruments WHERE membership_id IN (SELECT id FROM loyalty_memberships WHERE program_id IN ${zq})`);
    await q(`DELETE FROM loyalty_observations WHERE membership_id IN (SELECT id FROM loyalty_memberships WHERE program_id IN ${zq})`);
    await q(`DELETE FROM loyalty_memberships WHERE program_id IN ${zq}`);
    await q(`DELETE FROM loyalty_programs WHERE name LIKE 'ZQ42G%'`);
    await q(`DELETE FROM household_members WHERE display_name LIKE 'ZQ42G%'`);
    expect(await loadLoyaltyExpiry()).toEqual({ findings: [], hasMore: false, rules: [] });
    const without = await loadDigest(NOW);
    expect(withFindings).toEqual(without);
    const keys = (v: unknown): string[] => (v && typeof v === 'object' ? Object.entries(v).flatMap(([k, x]) => [k, ...keys(x)]) : []);
    expect(keys(withFindings).filter((k) => /loyalty/i.test(k))).toEqual([]);

    // No log line of this file carries data: no ZQ42G text, no endpoint, no calendar date beyond the
    // logger's own timestamp, and the step's own lines carry only a fixed message and two counts.
    for (const line of LOGS) {
      expect(line).not.toMatch(/zq42g/i);
      let parsed: Record<string, unknown> | null = null;
      try { parsed = JSON.parse(line); } catch { /* not a logger line */ }
      const { time: _time, ...rest } = parsed ?? { line };
      expect(JSON.stringify(rest)).not.toMatch(/[0-9]{4}-[0-9]{2}-[0-9]{2}/);
      if (parsed?.scope === 'loyalty-alerts') {
        expect(Object.keys(rest).every((k) => ['level', 'scope', 'message', 'pinged', 'recorded'].includes(k)), line).toBe(true);
      }
    }
    await clearWorld();
    await q(`DELETE FROM web_push_subscriptions WHERE endpoint LIKE '%zq42g%'`);
  });
});

