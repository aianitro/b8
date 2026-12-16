// Places (PL1) — the store: every read and write of `place_visits`, and of `household_members`'
// display name and pin colour. The page and the four route handlers come through here and nowhere
// else. No other table is read or written (SPEC.md Non-goals; acceptance #23 greps for it).
//
// ─── THE CATALOG DECIDES WHAT COUNTS (SPEC.md S1, S11) ────────────────────────────────────────────
//
// A stored row names its place by (kind, code) text with no foreign key, so a row may name a code a
// later catalog dropped (an orphan). Every read here filters by catalog membership IN SQL, with the
// three catalogs passed as parameters, so the list and the counts are one fragment and cannot
// disagree: an orphan is neither listed nor counted. It can still be deleted (`deleteVisit` checks
// the code's shape only); a PUT refuses it before it reaches this module.
//
// COUNTS ARE COUNT(DISTINCT code) PER MEMBER AND KIND over that filtered set, grouped by the member,
// so several members visiting one place never multiply anyone's count, and a member with no visits
// is a real 0 (a LEFT JOIN with nothing on the right), never NULL.
//
// ─── ORDER ─────────────────────────────────────────────────────────────────────────────────────
//
// Members by id. Visits by member id, then kind in the order country, state, park, then code in byte
// order (`COLLATE "C"`, so the database's locale cannot reorder `DC` and `De`). Nothing here relies on
// the order rows were inserted in.
//
// ─── THE YEAR CEILING IS POSTGRES'S CALENDAR ────────────────────────────────────────────────────
//
// The database refuses a year outside 1900 to 2100; "not later than this year" is checked here, with
// the year read from `CURRENT_DATE`, never from a JS clock, through the contract's pure
// `placeYearProblem` (which takes the year as a parameter so tests inject it).
//
// ─── ONE STATEMENT PER WRITE ───────────────────────────────────────────────────────────────────
//
// A PUT is one upsert on the unique key (member, kind, code), so two concurrent PUTs for one place
// leave one row. A repeated PUT with the same year changes nothing (the update is skipped when the
// year is not distinct, so `updated_at` stays too). A PUT of `null` clears the year and keeps the
// row: a row means visited, NULL means "year unknown", and nothing here ever writes 0.

import db from './db';
import { PLACE_COUNTRIES, PLACE_PARKS, PLACE_STATES } from '@b8/contracts/placesCatalog';
import {
  placeYearProblem,
  type PinColor, type PlaceCounts, type PlaceKind, type PlaceMemberPatchResponse, type PlacesResponse,
  type PlaceVisit, type PlaceVisitDeleteResponse, type PlaceVisitPutResponse,
} from '@b8/contracts/places';

/** Anything that runs a query: the pool, or one client inside a transaction. */
type Queryable = { query: typeof db.query };

/** A refusal a route turns into a response. The messages are fixed sentences that echo nothing. */
export type PlaceFailure = { ok: false; code: 'INVALID_INPUT' | 'NOT_FOUND'; message?: string };
export type PlaceResult<T> = { ok: true; value: T } | PlaceFailure;

const notFound = (): PlaceFailure => ({ ok: false, code: 'NOT_FOUND' });
const invalid = (message: string): PlaceFailure => ({ ok: false, code: 'INVALID_INPUT', message });

/** The three catalogs' codes, as the first three parameters of every filtered read. */
const CATALOG_PARAMS: [string[], string[], string[]] = [
  PLACE_COUNTRIES.map((c) => c.code),
  PLACE_STATES.map((s) => s.code),
  PLACE_PARKS.map((p) => p.code),
];

/** Rows of `place_visits` aliased `v` whose code is in its kind's catalog ($1, $2, $3). */
const IN_CATALOG = `((v.place_kind = 'country' AND v.place_code = ANY($1::text[]))
                  OR (v.place_kind = 'state' AND v.place_code = ANY($2::text[]))
                  OR (v.place_kind = 'park' AND v.place_code = ANY($3::text[])))`;

const COUNT_COLUMNS = `count(DISTINCT v.place_code) FILTER (WHERE v.place_kind = 'country')::int AS countries,
                       count(DISTINCT v.place_code) FILTER (WHERE v.place_kind = 'state')::int AS states,
                       count(DISTINCT v.place_code) FILTER (WHERE v.place_kind = 'park')::int AS parks`;

/** The same lock the insert trigger takes, so a colour change and a new member never pick one key at once. */
const COLOUR_LOCK = `SELECT pg_advisory_xact_lock(hashtext('household_members.pin_color'))`;

interface VisitRow { member_id: number; place_kind: PlaceKind; place_code: string; first_year: number | null }
const visitOf = (r: VisitRow): PlaceVisit => ({ memberId: r.member_id, kind: r.place_kind, code: r.place_code, year: r.first_year });

async function inTransaction<T>(begin: string, work: (q: Queryable) => Promise<T>): Promise<T> {
  const client = await db.connect();
  try {
    await client.query(begin);
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

// ─── Reads ─────────────────────────────────────────────────────────────────────────────────────

/**
 * What `GET /places` answers and what the page draws: every member in id order with their three
 * counts, and every catalog-valid visit in the order of the header. Both reads see one snapshot.
 */
export async function loadPlaces(): Promise<PlacesResponse> {
  return inTransaction('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY', async (q) => {
    const members = await q.query<{ id: number; display_name: string; pin_color: PinColor } & PlaceCounts>(
      `SELECT m.id, m.display_name, m.pin_color, ${COUNT_COLUMNS}
         FROM household_members m
         LEFT JOIN place_visits v ON v.member_id = m.id AND ${IN_CATALOG}
        GROUP BY m.id
        ORDER BY m.id`, CATALOG_PARAMS);
    const visits = await q.query<VisitRow>(
      `SELECT v.member_id, v.place_kind, v.place_code, v.first_year
         FROM place_visits v
        WHERE ${IN_CATALOG}
        ORDER BY v.member_id, array_position(ARRAY['country', 'state', 'park']::text[], v.place_kind), v.place_code COLLATE "C"`,
      CATALOG_PARAMS);
    return {
      members: members.rows.map((m) => ({
        id: m.id, displayName: m.display_name, pinColor: m.pin_color,
        counts: { countries: m.countries, states: m.states, parks: m.parks },
      })),
      visits: visits.rows.map(visitOf),
    };
  });
}

/** One member's three counts over catalog-valid rows; zeros for a member with no visits. */
export async function countsOf(memberId: number, q: Queryable = db): Promise<PlaceCounts> {
  const r = await q.query<PlaceCounts>(
    `SELECT ${COUNT_COLUMNS} FROM place_visits v WHERE v.member_id = $4 AND ${IN_CATALOG}`,
    [...CATALOG_PARAMS, memberId]);
  const { countries, states, parks } = r.rows[0];
  return { countries, states, parks };
}

/** This year on Postgres's calendar. */
export async function currentYear(q: Queryable = db): Promise<number> {
  return (await q.query<{ y: number }>('SELECT EXTRACT(YEAR FROM CURRENT_DATE)::int AS y')).rows[0].y;
}

// ─── Writes ────────────────────────────────────────────────────────────────────────────────────

/**
 * Mark a place visited, with a first-visit year or `null` for unknown. The caller has checked the
 * kind and that the code is in its catalog; this checks the year against this year and that the
 * member exists. Answers the stored visit and the member's counts.
 */
export async function putVisit(memberId: number, kind: PlaceKind, code: string, year: number | null): Promise<PlaceResult<PlaceVisitPutResponse>> {
  const problem = placeYearProblem(year, await currentYear());
  if (problem) return invalid(`year ${problem}.`);
  const r = await db.query<{ member: number }>(
    `WITH m AS (SELECT id FROM household_members WHERE id = $1),
          up AS (INSERT INTO place_visits (member_id, place_kind, place_code, first_year)
                 SELECT id, $2, $3, $4 FROM m
                 ON CONFLICT (member_id, place_kind, place_code)
                 DO UPDATE SET first_year = EXCLUDED.first_year, updated_at = NOW()
                 WHERE place_visits.first_year IS DISTINCT FROM EXCLUDED.first_year
                 RETURNING 1)
     SELECT (SELECT count(*)::int FROM m) AS member, (SELECT count(*)::int FROM up) AS changed`,
    [memberId, kind, code, year]);
  if (r.rows[0].member === 0) return notFound();
  const stored = await db.query<VisitRow>(
    `SELECT member_id, place_kind, place_code, first_year FROM place_visits
      WHERE member_id = $1 AND place_kind = $2 AND place_code = $3`, [memberId, kind, code]);
  // The member was deleted between the two statements: the visit went with it (ON DELETE CASCADE).
  if (!stored.rows[0]) return notFound();
  return { ok: true, value: { visit: visitOf(stored.rows[0]), counts: await countsOf(memberId) } };
}

/**
 * Remove a visit. The caller has checked the code's SHAPE only, so an orphan can be cleaned up.
 * Removing a visit that is not there is not an error: `removed: false`.
 */
export async function deleteVisit(memberId: number, kind: PlaceKind, code: string): Promise<PlaceResult<PlaceVisitDeleteResponse>> {
  const r = await db.query<{ member: number; removed: number }>(
    `WITH m AS (SELECT id FROM household_members WHERE id = $1),
          gone AS (DELETE FROM place_visits WHERE member_id = (SELECT id FROM m) AND place_kind = $2 AND place_code = $3 RETURNING 1)
     SELECT (SELECT count(*)::int FROM m) AS member, (SELECT count(*)::int FROM gone) AS removed`,
    [memberId, kind, code]);
  if (r.rows[0].member === 0) return notFound();
  return { ok: true, value: { removed: r.rows[0].removed > 0, counts: await countsOf(memberId) } };
}

/**
 * Change a member's pin colour. A key another member holds is refused, so two people never share a
 * colour through the page; setting the key the member already has is a quiet success. The check and
 * the update run under the colour lock, so two concurrent changes cannot both take one key.
 */
export async function setPinColor(id: number, pinColor: PinColor): Promise<PlaceResult<PlaceMemberPatchResponse>> {
  return inTransaction('BEGIN', async (q) => {
    await q.query(COLOUR_LOCK);
    const member = await q.query<{ id: number }>('SELECT id FROM household_members WHERE id = $1', [id]);
    if (!member.rows[0]) return notFound();
    const held = await q.query('SELECT 1 FROM household_members WHERE pin_color = $2 AND id <> $1 LIMIT 1', [id, pinColor]);
    if (held.rows[0]) return invalid('That colour belongs to another member.');
    await q.query('UPDATE household_members SET pin_color = $2 WHERE id = $1 AND pin_color IS DISTINCT FROM $2', [id, pinColor]);
    return { ok: true as const, value: { id, pinColor } };
  });
}
