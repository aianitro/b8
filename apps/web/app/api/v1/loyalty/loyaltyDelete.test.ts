// P8-42i14 — `DELETE /api/v1/loyalty/memberships/[id]` through the real handler, store and Postgres
// (T42i14-I1 to I6): what a delete removes and what it leaves, every reference that refuses it, the
// auth and id refusals, the foreign key as the backstop with the transaction rolling everything back,
// and an insert racing the delete (and, A1, a redemption link racing it).
//
// TIER 2, collected by `vitest.integration.config.mts`. The owner signs in through the real passkey
// path (`../auth/secondUserTestKit.ts`); a read-scope token is minted with `createPersonalToken`; the
// handler is called directly with a `NextRequest`. Every row is seeded raw, so each refusing reference
// is exactly the one under test, in a state no route would bother to make (a cancelled stay, a settled
// read) to show that state does not matter.
//
// "NOTHING CHANGED" IS A WHOLE SNAPSHOT: every row of every loyalty table this suite touches, for its
// own programs, people and memberships, as JSON, before and after.
//
// EVERYTHING IS FABRICATED: programs and people named `ZQ42I14 …`, codes of letters and the digit 4,
// small whole balances, and dates as offsets from Postgres's CURRENT_DATE.
//
// CLEANUP IS OF THIS SUITE'S OWN ROWS, in foreign-key order.

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import { NextRequest } from 'next/server';
import db from '@/lib/db';
import { createPersonalToken } from '@/lib/authSession';
import { loadOverview } from '@/lib/loyaltyStore';
import { bearer, bootstrapOwner, cookie, ORIGIN, resetAuth, type EnrolledUser } from '../auth/secondUserTestKit';
import * as route from './memberships/[id]/route';

// ─── The world ─────────────────────────────────────────────────────────────────────────────────

const PROGRAMS = `SELECT id FROM loyalty_programs WHERE name LIKE 'ZQ42I14%'`;
const MEMBERSHIPS = `SELECT id FROM loyalty_memberships WHERE program_id IN (${PROGRAMS})`;
const PROBE = 'zq42i14_probe';
let seq = 0;
const key = () => createHash('sha256').update(`zq42i14-${++seq}-${Math.random()}`).digest('hex');
const q = (text: string, values: unknown[] = []) => db.query(text, values);
const one = async (text: string, values: unknown[] = []) => (await q(text, values)).rows[0];

async function clearWorld(): Promise<void> {
  await q(`DROP TABLE IF EXISTS ${PROBE}`);
  await q(`DELETE FROM loyalty_transfers WHERE out_program_id IN (${PROGRAMS}) OR in_program_id IN (${PROGRAMS})`);
  for (const t of ['loyalty_inbox_reads', 'loyalty_inbox_booking_reads', 'loyalty_inbox_flight_reads']) {
    await q(`DELETE FROM ${t} WHERE program_id IN (${PROGRAMS})`);
  }
  // Stays take their redemptions with them (ON DELETE CASCADE); no leg here is an award.
  await q(`DELETE FROM loyalty_stays WHERE program_id IN (${PROGRAMS})`);
  await q(`DELETE FROM loyalty_segments WHERE program_id IN (${PROGRAMS})`);
  await q(`DELETE FROM loyalty_observations WHERE membership_id IN (${MEMBERSHIPS})`);
  await q(`DELETE FROM loyalty_instruments WHERE membership_id IN (${MEMBERSHIPS})`);
  await q(`DELETE FROM loyalty_memberships WHERE program_id IN (${PROGRAMS})`);
  await q(`DELETE FROM loyalty_programs WHERE name LIKE 'ZQ42I14%'`);
  await q(`DELETE FROM household_members WHERE display_name LIKE 'ZQ42I14%'`);
}

/** Every row this suite can have made, table by table, as text: "nothing changed" compares two of these. */
async function snapshot(): Promise<Record<string, string[]>> {
  const tables: [string, string][] = [
    ['household_members', `display_name LIKE 'ZQ42I14%'`],
    ['loyalty_programs', `name LIKE 'ZQ42I14%'`],
    ['loyalty_memberships', `program_id IN (${PROGRAMS})`],
    ['loyalty_observations', `membership_id IN (${MEMBERSHIPS})`],
    ['loyalty_instruments', `membership_id IN (${MEMBERSHIPS})`],
    ['loyalty_earn_rules', `membership_id IN (${MEMBERSHIPS})`],
    ['loyalty_elite_targets', `membership_id IN (${MEMBERSHIPS})`],
    ['loyalty_stays', `program_id IN (${PROGRAMS})`],
    ['loyalty_segments', `program_id IN (${PROGRAMS})`],
    ['loyalty_transfers', `out_program_id IN (${PROGRAMS}) OR in_program_id IN (${PROGRAMS})`],
    ['loyalty_inbox_reads', `program_id IN (${PROGRAMS})`],
    ['loyalty_inbox_booking_reads', `program_id IN (${PROGRAMS})`],
    ['loyalty_inbox_flight_reads', `program_id IN (${PROGRAMS})`],
    ['loyalty_redemptions', `stay_id IN (SELECT id FROM loyalty_stays WHERE program_id IN (${PROGRAMS}))`],
  ];
  const out: Record<string, string[]> = {};
  for (const [t, where] of tables) {
    out[t] = (await q(`SELECT row_to_json(x)::text AS r FROM ${t} x WHERE ${where} ORDER BY 1`)).rows.map((r) => r.r);
  }
  return out;
}

const count = async (table: string, column: string, id: number) =>
  Number((await one(`SELECT count(*)::int AS n FROM ${table} WHERE ${column} = $1`, [id])).n);

/**
 * Two people, a hotel program and an airline. Ana's hotel membership is the one deleted; Ben's hotel
 * membership and Ana's airline membership carry the same kinds of data, which must survive untouched.
 * Every membership gets two readings, two instruments (one used), one earn rule and an elite target.
 */
async function world() {
  const hotel = (await one(`INSERT INTO loyalty_programs (name, kind, default_unit) VALUES ('ZQ42I14 Hotels', 'hotel', 'points') RETURNING id`)).id as number;
  const air = (await one(`INSERT INTO loyalty_programs (name, kind, default_unit) VALUES ('ZQ42I14 Air', 'airline', 'miles') RETURNING id`)).id as number;
  const ana = (await one(`INSERT INTO household_members (display_name) VALUES ('ZQ42I14 Ana') RETURNING id`)).id as number;
  const ben = (await one(`INSERT INTO household_members (display_name) VALUES ('ZQ42I14 Ben') RETURNING id`)).id as number;
  const membership = async (member: number, program: number, unit: string) => {
    const id = (await one(`INSERT INTO loyalty_memberships (member_id, program_id, member_number, tier) VALUES ($1, $2, $3, 'ZQ42I14 Gold') RETURNING id`,
      [member, program, `ZQ42I14N${member}${program}`])).id as number;
    await q(`INSERT INTO loyalty_observations (membership_id, as_of, balance, unit, source) VALUES ($1, CURRENT_DATE - 9, 4, $2, 'typed'), ($1, CURRENT_DATE - 2, 44, $2, 'typed')`, [id, unit]);
    await q(`INSERT INTO loyalty_instruments (membership_id, kind, description, expires_on, used_on, source) VALUES
             ($1, 'free_night', 'ZQ42I14 night', CURRENT_DATE + 40, NULL, 'typed'), ($1, 'travel_credit', 'ZQ42I14 credit', NULL, CURRENT_DATE - 4, 'typed')`, [id]);
    await q(`INSERT INTO loyalty_earn_rules (membership_id, position, match_kind, match_text, rate) VALUES ($1, 1, 'merchant', 'ZQ42I14 Shop', 4)`, [id]);
    await q(`INSERT INTO loyalty_elite_targets (membership_id, target_nights, stated_year) VALUES ($1, 4, EXTRACT(YEAR FROM CURRENT_DATE)::int)`, [id]);
    return id;
  };
  return {
    hotel, air, ana, ben,
    target: await membership(ana, hotel, 'points'),
    benHotel: await membership(ben, hotel, 'points'),
    anaAir: await membership(ana, air, 'miles'),
  };
}
type World = Awaited<ReturnType<typeof world>>;

// ─── Requests ──────────────────────────────────────────────────────────────────────────────────

type Who = EnrolledUser | { bearer: string } | null;
const auth = (who: Who) => (who === null ? {} : 'bearer' in who ? bearer(who.bearer) : cookie(who.token));
async function del(id: number | string, who: Who = owner): Promise<{ status: number; text: string; body: { error?: { code: string; message: string } } }> {
  const req = new NextRequest(`${ORIGIN}/api/v1/loyalty/memberships/${id}`, {
    method: 'DELETE',
    headers: { host: 'localhost:3000', ...auth(who) },
  } as ConstructorParameters<typeof NextRequest>[1]);
  const r = await route.DELETE(req, { params: Promise.resolve({ id: String(id) }) });
  const text = await r.text();
  let body = {};
  try { body = JSON.parse(text); } catch { /* 204 has no body */ }
  return { status: r.status, text, body };
}

let owner: EnrolledUser;
let readTok: { bearer: string };
const lines: string[] = [];

beforeAll(async () => {
  const capture = (...args: unknown[]) => { lines.push(args.map(String).join(' ')); };
  for (const m of ['log', 'info', 'warn', 'error', 'debug'] as const) vi.spyOn(console, m).mockImplementation(capture);
  await clearWorld();
  await resetAuth();
  owner = await bootstrapOwner();
  readTok = { bearer: (await createPersonalToken({ label: 'zq42i14 read', scope: 'read', userId: owner.userId })).token };
}, 60_000);
beforeEach(async () => {
  lines.length = 0;
  await clearWorld();
});
afterAll(async () => {
  await clearWorld();
  await resetAuth();
  vi.restoreAllMocks();
});

/** Every refusing reference, each made alone on the target, with the sentence its 409 must carry. */
const REFERENCES: { name: string; message: string; make: (w: World) => Promise<void> }[] = [
  { name: 'a stay (cancelled)', message: 'A hotel stay is recorded on this membership. Nothing was deleted.',
    make: async (w) => { await q(`INSERT INTO loyalty_stays (membership_id, program_id, confirmation_code, check_in, check_out, state, source)
                                  VALUES ($1, $2, 'ZQFOURTEENA', CURRENT_DATE - 3, CURRENT_DATE - 1, 'cancelled', 'typed')`, [w.target, w.hotel]); } },
  { name: 'a flight segment', message: 'A flight is recorded on this membership. Nothing was deleted.',
    make: async (w) => { await q(`INSERT INTO loyalty_segments (membership_id, program_id, confirmation_code, flight_date, origin, destination, carrier, flight_number, state, source)
                                  VALUES ($1, $2, 'ZQFOURTEENB', CURRENT_DATE + 4, 'ZQA', 'ZQB', 'ZQ', '4', 'booked', 'typed')`, [w.target, w.hotel]); } },
  { name: 'a transfer, out side', message: 'A point transfer is recorded on this membership. Nothing was deleted.',
    make: async (w) => { await q(`INSERT INTO loyalty_transfers (out_program_id, out_membership_id, out_amount, out_date, out_source, dismissed)
                                  VALUES ($1, $2, '4', CURRENT_DATE - 1, 'typed', true)`, [w.hotel, w.target]); } },
  { name: 'a transfer, in side', message: 'A point transfer is recorded on this membership. Nothing was deleted.',
    make: async (w) => { await q(`INSERT INTO loyalty_transfers (in_program_id, in_membership_id, in_amount, in_date, in_source)
                                  VALUES ($1, $2, '4', CURRENT_DATE - 1, 'typed')`, [w.hotel, w.target]); } },
  { name: 'a balance read by membership', message: 'A balance read from mail points at this membership. Nothing was deleted.',
    make: async (w) => { await q(`INSERT INTO loyalty_inbox_reads (dedupe_key, program_id, received_on, state, attempts, reason, suffix, balance, unit, as_of, program_check, membership_id, read_on)
                                  VALUES ($1, $2, CURRENT_DATE - 1, 'pending', 1, 'no_baseline', 'ZQ44', 44, 'points', CURRENT_DATE - 1, 'match', $3, CURRENT_DATE)`, [key(), w.hotel, w.target]); } },
  // The read names ANOTHER membership but the target's observation: the schema allows it, and it refuses.
  { name: 'a balance read by observation only', message: 'A balance read from mail points at this membership. Nothing was deleted.',
    make: async (w) => {
      const obs = (await one(`SELECT id FROM loyalty_observations WHERE membership_id = $1 ORDER BY id LIMIT 1`, [w.target])).id;
      await q(`INSERT INTO loyalty_inbox_reads (dedupe_key, program_id, received_on, state, attempts, suffix, balance, unit, as_of, program_check, membership_id, observation_id, read_on, resolved_on)
               VALUES ($1, $2, CURRENT_DATE - 1, 'applied', 1, 'ZQ44', 44, 'points', CURRENT_DATE - 1, 'match', $3, $4, CURRENT_DATE, CURRENT_DATE)`, [key(), w.hotel, w.benHotel, obs]);
    } },
  { name: 'a booking read (stale)', message: 'A hotel booking read from mail points at this membership. Nothing was deleted.',
    make: async (w) => { await q(`INSERT INTO loyalty_inbox_booking_reads (dedupe_key, program_id, received_on, state, attempts, kind, program_check, membership_id, read_on, resolved_on)
                                  VALUES ($1, $2, CURRENT_DATE - 1, 'stale', 1, 'hotel_booked', 'match', $3, CURRENT_DATE, CURRENT_DATE)`, [key(), w.hotel, w.target]); } },
  { name: 'a flight read (placed by hand)', message: 'A flight booking read from mail points at this membership. Nothing was deleted.',
    make: async (w) => { await q(`INSERT INTO loyalty_inbox_flight_reads (dedupe_key, program_id, received_on, state, attempts, kind, program_check, reason, membership_id, read_on, resolved_on)
                                  VALUES ($1, $2, CURRENT_DATE - 1, 'placed_by_hand', 1, 'flight_booked', 'not_stated', 'no_suffix', $3, CURRENT_DATE, CURRENT_DATE)`, [key(), w.hotel, w.target]); } },
  // A redemption of Ben's award stay paid with one of the target's certificates (raw SQL can make it).
  { name: 'a redemption paid with its certificate', message: "A redemption was paid with one of this membership's certificates. Nothing was deleted.",
    make: async (w) => {
      const stay = (await one(`INSERT INTO loyalty_stays (membership_id, program_id, confirmation_code, check_in, check_out, state, source, award)
                               VALUES ($1, $2, 'ZQFOURTEENC', CURRENT_DATE - 3, CURRENT_DATE - 1, 'booked', 'typed', true) RETURNING id`, [w.benHotel, w.hotel])).id;
      const instrument = (await one(`SELECT id FROM loyalty_instruments WHERE membership_id = $1 ORDER BY id LIMIT 1`, [w.target])).id;
      const r = await q(`UPDATE loyalty_redemptions SET instrument_id = $1 WHERE stay_id = $2`, [instrument, stay]);
      expect(r.rowCount, 'the award stay made its redemption').toBe(1);
    } },
];

describe('deleting a membership (P8-42i14)', () => {
  it('T42i14-I1: a delete removes the membership with its readings, instruments, earn rule and elite target, and nothing else; a second delete is 404', async () => {
    const w = await world();
    for (const [t, c] of [['loyalty_observations', 'membership_id'], ['loyalty_instruments', 'membership_id'], ['loyalty_earn_rules', 'membership_id'], ['loyalty_elite_targets', 'membership_id']]) {
      expect(await count(t, c, w.target), t).toBeGreaterThan(0);
    }
    const before = await snapshot();
    // A row is the target's by `id` in the memberships table and by `membership_id` everywhere else.
    const others = (t: string) => before[t].filter((r) => !new RegExp(`"${t === 'loyalty_memberships' ? 'id' : 'membership_id'}":${w.target}[,}]`).test(r));

    const res = await del(w.target);
    expect(res.status).toBe(204);
    expect(res.text).toBe('');

    // The target and all of its own rows are gone.
    expect(await count('loyalty_memberships', 'id', w.target)).toBe(0);
    for (const t of ['loyalty_observations', 'loyalty_instruments', 'loyalty_earn_rules', 'loyalty_elite_targets']) {
      expect(await count(t, 'membership_id', w.target), t).toBe(0);
    }
    // Everything else is byte for byte as it was: the other memberships' rows, the people, the programs.
    const after = await snapshot();
    expect(after.household_members).toEqual(before.household_members);
    expect(after.household_members).toHaveLength(2);
    expect(after.loyalty_programs).toEqual(before.loyalty_programs);
    expect(after.loyalty_programs).toHaveLength(2);
    for (const t of ['loyalty_memberships', 'loyalty_observations', 'loyalty_instruments', 'loyalty_earn_rules', 'loyalty_elite_targets']) {
      expect(after[t], t).toEqual(others(t));
      expect(after[t].length, t).toBeLessThan(before[t].length);
      expect(after[t].length, t).toBeGreaterThan(0);
    }
    expect(after.loyalty_memberships).toHaveLength(2);
    expect(after.loyalty_observations).toHaveLength(4);
    expect(after.loyalty_instruments).toHaveLength(4);
    // The page no longer carries it; the other two still do.
    const overview = await loadOverview();
    const ids = overview.cards.flatMap((c) => c.memberships.map((m) => m.id));
    expect(ids).not.toContain(w.target);
    expect(ids).toEqual(expect.arrayContaining([w.benHotel, w.anaAir]));
    expect(overview.instruments.some((i) => i.membershipId === w.target)).toBe(false);

    // One structured line, a count only: no name, number or id.
    const logged = lines.filter((l) => l.includes('loyalty membership deleted'));
    expect(logged).toHaveLength(1);
    expect(JSON.parse(logged[0])).toMatchObject({ level: 'info', scope: 'loyalty', message: 'loyalty membership deleted', count: 1 });
    expect(Object.keys(JSON.parse(logged[0])).sort()).toEqual(['count', 'level', 'message', 'scope', 'time']);
    for (const l of lines) expect(l).not.toMatch(/ZQ42I14/);

    // A second delete of the same id is 404 and changes nothing.
    const again = await del(w.target);
    expect(again.status).toBe(404);
    expect(again.body.error?.code).toBe('NOT_FOUND');
    expect(await snapshot()).toEqual(after);
  });

  it('T42i14-I2: every refusing reference is 409 MEMBERSHIP_IN_USE with its own sentence, and nothing is deleted', async () => {
    for (const ref of REFERENCES) {
      await clearWorld();
      const w = await world();
      await ref.make(w);
      const before = await snapshot();
      const res = await del(w.target);
      expect(res.status, ref.name).toBe(409);
      expect(res.body.error, ref.name).toEqual({ code: 'MEMBERSHIP_IN_USE', message: ref.message });
      // The sentence names the kind of reference only: no name, number, code or id.
      for (const leak of ['ZQ42I14', 'ZQFOURTEEN', 'ZQ44', String(w.target)]) expect(res.text, `${ref.name}: ${leak}`).not.toContain(leak);
      expect(await snapshot(), ref.name).toEqual(before);
      expect(lines.some((l) => l.includes('loyalty membership deleted')), ref.name).toBe(false);
    }
    expect(REFERENCES).toHaveLength(9);
  });

  it('T42i14-I3: unknown id 404, malformed id 400, read scope 403 and no credential 401, each changing nothing', async () => {
    const w = await world();
    const before = await snapshot();
    const unknown = await del(2 ** 30);
    expect(unknown.status).toBe(404);
    expect(unknown.body.error?.code).toBe('NOT_FOUND');
    for (const bad of ['abc', '0', '-1', '1.5']) {
      const r = await del(bad);
      expect(r.status, bad).toBe(400);
      expect(r.body.error?.code, bad).toBe('INVALID_INPUT');
    }
    const scoped = await del(w.target, readTok);
    expect(scoped.status).toBe(403);
    expect(scoped.body.error?.code).toBe('INSUFFICIENT_SCOPE');
    const anon = await del(w.target, null);
    expect(anon.status).toBe(401);
    expect(await snapshot()).toEqual(before);
    expect(await count('loyalty_memberships', 'id', w.target)).toBe(1);
  });

  it('T42i14-I4: a reference the check does not know is refused by its foreign key as the same 409, and the whole delete rolls back', async () => {
    const w = await world();
    // A table this code has never heard of, pointing at the membership: only the foreign key can stop
    // the delete, and it does so at the membership's own DELETE, after the readings and instruments
    // were already deleted inside the transaction.
    await q(`CREATE TABLE ${PROBE} (membership_id INTEGER NOT NULL REFERENCES loyalty_memberships(id))`);
    try {
      await q(`INSERT INTO ${PROBE} (membership_id) VALUES ($1)`, [w.target]);
      const before = await snapshot();
      const res = await del(w.target);
      expect(res.status).toBe(409);
      expect(res.body.error?.code).toBe('MEMBERSHIP_IN_USE');
      expect(res.body.error?.message).toBe('Trips, transfers, redemptions or mail readings still point at this membership. Nothing was deleted.');
      // Rolled back: the readings and instruments deleted before the failing statement are all back.
      expect(await snapshot()).toEqual(before);
      expect(await count('loyalty_observations', 'membership_id', w.target)).toBe(2);
      expect(await count('loyalty_instruments', 'membership_id', w.target)).toBe(2);
    } finally {
      await q(`DROP TABLE IF EXISTS ${PROBE}`);
    }
  });

  it('T42i14-I5: a stay inserted while the delete waits for the row is seen, and the delete is refused', async () => {
    const w = await world();
    const client = await db.connect();
    try {
      // The stay's insert holds the share lock its foreign key check took on the membership row.
      await client.query('BEGIN');
      await client.query(`INSERT INTO loyalty_stays (membership_id, program_id, confirmation_code, check_in, check_out, state, source)
                          VALUES ($1, $2, 'ZQFOURTEEND', CURRENT_DATE - 3, CURRENT_DATE - 1, 'booked', 'typed')`, [w.target, w.hotel]);
      let settled = false;
      const pending = del(w.target).then((r) => { settled = true; return r; });
      await new Promise((r) => setTimeout(r, 400));
      expect(settled, 'the delete waits for the row lock').toBe(false);
      await client.query('COMMIT');
      const res = await pending;
      expect(res.status).toBe(409);
      expect(res.body.error?.message).toBe('A hotel stay is recorded on this membership. Nothing was deleted.');
    } finally {
      await client.query('ROLLBACK').catch(() => {});
      client.release();
    }
    expect(await count('loyalty_memberships', 'id', w.target)).toBe(1);
    expect(await count('loyalty_observations', 'membership_id', w.target)).toBe(2);
    expect(await count('loyalty_stays', 'membership_id', w.target)).toBe(1);
  });

  // P8-42i14 A1 (review N1). The ordering made deterministic here: the redemption UPDATE comes FIRST
  // and is still uncommitted when the delete starts. Its foreign key check holds a share lock on the
  // target's instrument row, so the delete waits at its instruments lock, and once the UPDATE commits
  // the reference check sees the redemption and refuses. Without that lock the delete would not see
  // the uncommitted link, would wait at its instruments DELETE instead, and would then null the link
  // through ON DELETE SET NULL and answer 204.
  it('T42i14-I6: a redemption pointed at one of its certificates while the delete starts is never silently unlinked; the delete is refused', async () => {
    const w = await world();
    const stay = (await one(`INSERT INTO loyalty_stays (membership_id, program_id, confirmation_code, check_in, check_out, state, source, award)
                             VALUES ($1, $2, 'ZQFOURTEENE', CURRENT_DATE - 3, CURRENT_DATE - 1, 'booked', 'typed', true) RETURNING id`, [w.benHotel, w.hotel])).id;
    const instrument = (await one(`SELECT id FROM loyalty_instruments WHERE membership_id = $1 ORDER BY id LIMIT 1`, [w.target])).id;
    const client = await db.connect();
    try {
      await client.query('BEGIN');
      const updated = await client.query(`UPDATE loyalty_redemptions SET instrument_id = $1 WHERE stay_id = $2`, [instrument, stay]);
      expect(updated.rowCount).toBe(1);
      let settled = false;
      const pending = del(w.target).then((r) => { settled = true; return r; });
      await new Promise((r) => setTimeout(r, 400));
      expect(settled, 'the delete waits for the instrument row').toBe(false);
      await client.query('COMMIT');
      const res = await pending;
      expect(res.status).toBe(409);
      expect(res.body.error).toEqual({ code: 'MEMBERSHIP_IN_USE', message: "A redemption was paid with one of this membership's certificates. Nothing was deleted." });
    } finally {
      await client.query('ROLLBACK').catch(() => {});
      client.release();
    }
    // The link is intact, never NULL, and nothing of the target is gone.
    expect((await one(`SELECT instrument_id FROM loyalty_redemptions WHERE stay_id = $1`, [stay])).instrument_id).toBe(instrument);
    expect(await count('loyalty_memberships', 'id', w.target)).toBe(1);
    expect(await count('loyalty_instruments', 'membership_id', w.target)).toBe(2);
    expect(await count('loyalty_observations', 'membership_id', w.target)).toBe(2);
  });
});
