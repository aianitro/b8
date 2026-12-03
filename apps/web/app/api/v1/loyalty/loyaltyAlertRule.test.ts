// P8-42g — the inactivity rule route (T42g-I6) and how typed rules move findings and notices
// (T42g-I7), through the real handler against a real Postgres.
//
// TIER 2, collected by `vitest.integration.config.mts` with the scratch-database guard in its setup
// files. People sign in through the real passkey path (`../auth/secondUserTestKit.ts`); bearer tokens
// are minted with `createPersonalToken`; the handler is called directly with a `NextRequest`.
//
// EVERY DATE IS POSTGRES'S, and push is faked exactly as in `loyaltyAlerts.test.ts`: in-process VAPID
// keys and a recording `fetch` answering 201, endpoints under `push.example.invalid` carrying `zq42g`.
// No model, no mail, no network.
//
// EVERYTHING IS FABRICATED: ZQ42G programs, members and users, a member number built at run time and
// balances of two repeated digits. An id that must not exist is built here (`2 ** 30`).
//
// CLEANUP: notices, rules, observations, memberships, programs and members of this file, in that
// order, then the push subscriptions and the auth tables (`resetAuth`).

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import db from '@/lib/db';
import { createPersonalToken } from '@/lib/authSession';
import { loadLoyaltyExpiry } from '@/lib/loyaltyAlertStore';
import { runLoyaltyAlertsDaily } from '@/lib/loyaltyAlerts';
import { LoyaltyInactivityRuleResponseSchema } from '@b8/contracts/loyalty';
import { bearer, bootstrapOwner, cookie, enrolSecondUser, installFabricatedVapid, resetAuth, type EnrolledUser } from '../auth/secondUserTestKit';
import { POST as rulePOST } from './programs/[id]/inactivity/route';

const ORIGIN = 'http://localhost:3000';
const q = <R extends Record<string, unknown> = Record<string, unknown>>(sql: string, values: unknown[] = []) => db.query<R>(sql, values);

const LOGS: string[] = [];
for (const s of ['log', 'info', 'warn', 'error'] as const) vi.spyOn(console, s).mockImplementation((...args: unknown[]) => { LOGS.push(args.map(String).join(' ')); });

type Who = EnrolledUser | { bearer: string } | null;
/** A POST to the rule route of `id` with a raw body text (so a non-JSON body can be sent). */
function call(who: Who, id: number | string, raw: string | undefined) {
  const auth = who === null ? {} : 'bearer' in who ? bearer(who.bearer) : cookie(who.token);
  const req = new NextRequest(`${ORIGIN}/api/v1/loyalty/programs/${id}/inactivity`, {
    method: 'POST', headers: { host: 'localhost:3000', 'content-type': 'application/json', ...auth }, body: raw,
  });
  return rulePOST(req, { params: Promise.resolve({ id: String(id) }) });
}
async function send(who: Who, id: number | string, body: unknown, raw = false) {
  const res = await call(who, id, raw ? String(body) : JSON.stringify(body));
  const text = await res.text();
  let json: { success?: boolean; data?: { rule?: { programId: number; months: number | null } }; error?: { code: string; message: string } } = {};
  try { json = JSON.parse(text); } catch { /* reported by the status checks */ }
  return { status: res.status, text, json };
}

let owner: EnrolledUser;
let second: EnrolledUser;
let readTok: { bearer: string };
const ENDPOINTS = ['https://push.example.invalid/zq42g-rule-owner', 'https://push.example.invalid/zq42g-rule-second'];

async function clearWorld(): Promise<void> {
  const zq = `(SELECT id FROM loyalty_programs WHERE name LIKE 'ZQ42G%')`;
  await q('DELETE FROM loyalty_alert_notices');
  await q('DELETE FROM loyalty_inactivity_rules');
  await q(`DELETE FROM loyalty_observations WHERE membership_id IN (SELECT id FROM loyalty_memberships WHERE program_id IN ${zq})`);
  await q(`DELETE FROM loyalty_memberships WHERE program_id IN ${zq}`);
  await q(`DELETE FROM loyalty_programs WHERE name LIKE 'ZQ42G%'`);
  await q(`DELETE FROM household_members WHERE display_name LIKE 'ZQ42G%'`);
}

let seq = 0;
const program = async (name: string) =>
  (await q<{ id: number }>(`INSERT INTO loyalty_programs (name, kind, default_unit) VALUES ($1, 'hotel', 'points') RETURNING id`, [name])).rows[0].id;
async function membership(programId: number, number: string | null = null): Promise<number> {
  seq++;
  const memberId = (await q<{ id: number }>('INSERT INTO household_members (display_name) VALUES ($1) RETURNING id', [`ZQ42G Rule Member ${seq}`])).rows[0].id;
  return (await q<{ id: number }>('INSERT INTO loyalty_memberships (member_id, program_id, member_number) VALUES ($1, $2, $3) RETURNING id', [memberId, programId, number])).rows[0].id;
}
/** One positive reading `months` months and `days` days before today: the anchor of a membership with no other activity. */
const readingBack = (membershipId: number, months: number, days: number) =>
  q(`INSERT INTO loyalty_observations (membership_id, as_of, balance, unit, source) VALUES ($1, ((CURRENT_DATE - make_interval(months => $2))::date + $3::int), 22, 'points', 'typed')`,
    [membershipId, months, days]);
const rulesTable = async () => (await q<{ program_id: number; months: number }>('SELECT program_id, months FROM loyalty_inactivity_rules ORDER BY program_id')).rows;

/** One step run under a recording `fetch`; the endpoints it addressed, sorted. */
async function run(): Promise<string[]> {
  const targets: string[] = [];
  vi.stubGlobal('fetch', async (input: string | URL | Request) => { targets.push(String(input)); return new Response(null, { status: 201 }); });
  try {
    await runLoyaltyAlertsDaily();
  } finally {
    vi.unstubAllGlobals();
  }
  return targets.sort();
}

beforeAll(async () => {
  await resetAuth();
  await clearWorld();
  owner = await bootstrapOwner();
  second = await enrolSecondUser(owner.token);
  await q(`UPDATE users SET display_name = 'ZQ42G Rule Owner' WHERE id = $1`, [owner.userId]);
  await q(`UPDATE users SET display_name = 'ZQ42G Rule Second' WHERE id = $1`, [second.userId]);
  readTok = { bearer: (await createPersonalToken({ label: 'zq42g read', scope: 'read', userId: owner.userId })).token };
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

describe('P8-42g the inactivity rule route', () => {
  it('T42g-I6: auth first, set, replace and clear, byte-identical refusals that echo nothing, 404, and a race', async () => {
    await clearWorld();
    const p = await program('ZQ42G Hotels');
    const NAME = 'ZQ42G Hotels';

    // Auth before anything: no credential 401, a read-scope token 403, and nothing written.
    expect((await send(null, p, { months: 24 })).status).toBe(401);
    expect((await send(readTok, p, { months: 24 })).status).toBe(403);
    expect(await rulesTable()).toEqual([]);

    // Set, agree with the loader, replace, clear, clear again.
    const set = await send(owner, p, { months: 24 });
    expect(set.status).toBe(200);
    expect(LoyaltyInactivityRuleResponseSchema.safeParse(set.json).success).toBe(true);
    expect(set.json.data).toEqual({ rule: { programId: p, months: 24 } });
    expect(set.text).not.toContain(NAME);
    expect((await loadLoyaltyExpiry()).rules).toEqual([{ programId: p, months: 24 }]);
    const replaced = await send(second, p, { months: 18 });
    expect([replaced.status, replaced.json.data]).toEqual([200, { rule: { programId: p, months: 18 } }]);
    expect(await rulesTable()).toEqual([{ program_id: p, months: 18 }]);
    expect((await loadLoyaltyExpiry()).rules).toEqual([{ programId: p, months: 18 }]);
    const cleared = await send(owner, p, { months: null });
    expect([cleared.status, cleared.json.data]).toEqual([200, { rule: { programId: p, months: null } }]);
    expect(LoyaltyInactivityRuleResponseSchema.safeParse(cleared.json).success).toBe(true);
    expect((await loadLoyaltyExpiry()).rules).toEqual([]);
    expect((await send(owner, p, { months: null })).status).toBe(200);

    // Refusals: 400 INVALID_INPUT, one body per class whatever was sent, no id, months or name in it.
    await send(owner, p, { months: 12 });
    const bodies = [{ months: 0 }, { months: 121 }, { months: 1.5 }, { months: '24' }, { months: 24, unit: 'months' }, {}];
    const answers = [];
    for (const b of bodies) answers.push(await send(owner, p, b));
    answers.push(await send(owner, p, '{ months: 24', true));
    for (const a of answers) {
      expect(a.status).toBe(400);
      expect(a.json.error?.code).toBe('INVALID_INPUT');
      for (const echo of [String(p), '121', '1.5', '24', NAME, 'unit']) expect(a.text, echo).not.toContain(echo);
    }
    expect(new Set(answers.map((a) => a.text)).size).toBe(1);
    const badIds = [];
    for (const id of ['0', '-3', 'abc', '1.5']) badIds.push(await send(owner, id, { months: 24 }));
    for (const a of badIds) {
      expect([a.status, a.json.error?.code]).toEqual([400, 'INVALID_INPUT']);
      expect(a.text).not.toContain('abc');
    }
    expect(new Set(badIds.map((a) => a.text)).size).toBe(1);
    expect(badIds[0].text).not.toBe(answers[0].text);
    expect(await rulesTable()).toEqual([{ program_id: p, months: 12 }]);

    // An unknown program is 404, and nothing is written.
    const unknown = await send(owner, 2 ** 30, { months: 24 });
    expect([unknown.status, unknown.json.error?.code]).toEqual([404, 'NOT_FOUND']);
    expect(LoyaltyInactivityRuleResponseSchema.safeParse(unknown.json).success).toBe(true);
    expect(await rulesTable()).toEqual([{ program_id: p, months: 12 }]);

    // Two simultaneous sets: two 200s and one stored rule, one of the two.
    const race = await Promise.all([send(owner, p, { months: 30 }), send(second, p, { months: 36 })]);
    expect(race.map((r) => r.status)).toEqual([200, 200]);
    const stored = await rulesTable();
    expect(stored).toHaveLength(1);
    expect([30, 36]).toContain(stored[0].months);
  });

  it('T42g-I7: a typed rule makes a finding, clearing removes it, a moved due date re-arms and a re-save does not', async () => {
    await clearWorld();
    installFabricatedVapid();
    for (const [e, u] of [[ENDPOINTS[0], owner.userId], [ENDPOINTS[1], second.userId]] as const) {
      await q('INSERT INTO web_push_subscriptions (endpoint, user_id) VALUES ($1, $2) ON CONFLICT (endpoint) DO UPDATE SET user_id = EXCLUDED.user_id, revoked_at = NULL', [e, u]);
    }
    const p = await program('ZQ42G Hotels');
    const NUMBER = ['ZQ42G', 'RULE', 'V'.repeat(4)].join('-');
    // Under twelve months: one membership lapses in about ten days, the other in about seventy.
    const near = await membership(p, NUMBER);
    await readingBack(near, 12, 10);
    const far = await membership(p);
    await readingBack(far, 12, 70);
    const lapsing = async () => (await loadLoyaltyExpiry()).findings.filter((f) => f.kind === 'inactivity');

    // No rule, no finding and no ping.
    expect(await lapsing()).toEqual([]);
    expect(await run()).toEqual([]);

    // Thirteen months: typing the rule makes the near membership a finding at once (about forty days
    // out, so no threshold is crossed yet). An earlier day's run is taken to have told both users about
    // that due date: its notice rows are written raw.
    expect((await send(owner, p, { months: 13 })).status).toBe(200);
    const thirteen = await lapsing();
    expect(thirteen.map((f) => f.membershipId)).toEqual([near]);
    expect(await run()).toEqual([]);
    for (const u of [owner.userId, second.userId]) for (const t of [30, 7]) {
      await q(`INSERT INTO loyalty_alert_notices (kind, subject_id, due_on, threshold, recipient_user_id) VALUES ('inactivity', $1, $2::date, $3, $4)`,
        [near, thirteen[0].dueOn, t, u]);
    }

    // Twelve months moves the due date to about ten days out: a new date nobody was told about, so
    // the notices re-arm and both users are pinged. The far membership stays over the window.
    expect((await send(second, p, { months: 12 })).status).toBe(200);
    const twelve = await lapsing();
    expect(twelve.map((f) => f.membershipId)).toEqual([near]);
    expect(twelve[0].dueOn).not.toBe(thirteen[0].dueOn);
    expect(await run()).toEqual([...ENDPOINTS].sort());
    expect(await run()).toEqual([]);
    // Re-saving the same months moves nothing and re-arms nothing.
    expect((await send(owner, p, { months: 12 })).status).toBe(200);
    expect((await lapsing())[0].dueOn).toBe(twelve[0].dueOn);
    expect(await run()).toEqual([]);

    // Clearing the rule removes the finding, leaves its notice rows to expire, and sends nothing further.
    const rows = (await q('SELECT count(*)::int AS n FROM loyalty_alert_notices')).rows[0].n;
    expect((await send(owner, p, { months: null })).status).toBe(200);
    expect(await lapsing()).toEqual([]);
    expect((await q('SELECT count(*)::int AS n FROM loyalty_alert_notices')).rows[0].n).toBe(rows);
    expect(await run()).toEqual([]);

    // Nothing this file logged carries data.
    for (const line of LOGS) {
      expect(line).not.toMatch(/zq42g/i);
      expect(line).not.toContain(NUMBER);
    }
    await clearWorld();
    await q(`DELETE FROM web_push_subscriptions WHERE endpoint LIKE '%zq42g%'`);
  });
});
