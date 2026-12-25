// TV1a — the converted fixture read back through the app (TV1-V1 to V6, with V4b from amendment A0a;
// plan/tasks/TV1-travel-unify/SPEC.md acceptance #10). The TV1a migration has converted `lib/travel/fixtures/tv1a-seed.sql`
// on `b8_tv1a_conv` (block C); this suite reads the result through the stores (`listTrips`, `tripDetail`) and the
// `GET /travel/map` handler, and checks the names, places, members, flags, tabs and per-member counts LITERALLY against
// the fixture. Nothing is recomputed from the old tables in code: a derivation here would agree with a wrong migration.
//
// ONLY ON THE CONVERSION DATABASE. The suite is collected by every tier-2 run, including the full one on
// `b8_tv1a_throwaway` (acceptance #14), where the fixture does not exist. It runs when the database is `b8_tv1a_conv` and
// is skipped, as a whole and visibly, anywhere else; ON `b8_tv1a_conv` a missing fixture is a failure, never a skip, so
// acceptance #10 cannot pass vacuously.
//
// READ ONLY. It runs between blocks D and E, which assert on the same rows afterwards, so it writes no item, place,
// member, visit or plan. The only rows it touches are its own auth tokens (`travelTestKit.ts`). It refuses to run on a
// database that does not hold the fixture, rather than pass vacuously.
//
// The expected values are the fixture's: members `ZQTV Ann`, `ZQTV Bob`, `ZQTV Cy`, `ZQTV Dee` (Dee holds the seed's
// V3; see the seed's header for why), trips `ZQTV Spring` and `ZQTV Old`, and the nine converted items.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import db from '@/lib/db';
import { listTrips, tripDetail } from '@/lib/tripsStore';
import { TRIP_UNDATED_LABEL, TripDetailSchema, TripListResponseSchema, type TripDetail, type TripSummary } from '@b8/contracts/trips';
import { TravelMapResponseSchema, travelPlaceLabel, type TravelMapResponse } from '@b8/contracts/travel';
import { apiSuccessResponseSchema } from '@b8/contracts/envelope';
import { ORIGIN } from '../auth/secondUserTestKit';
import * as mapRoute from '../travel/map/route';
import { conversionAuth, releaseConversionAuth, type ConversionAuth } from './travelTestKit';

const ON_CONVERSION_DB = (await db.query<{ d: string }>('SELECT current_database() AS d')).rows[0].d === 'b8_tv1a_conv';

let auth: ConversionAuth | undefined;
let past: TripSummary[];
let upcoming: TripSummary[];
let map: TravelMapResponse;
const member: Record<'Ann' | 'Bob' | 'Cy' | 'Dee', number> = { Ann: 0, Bob: 0, Cy: 0, Dee: 0 };

const SEEDED = ['ZQTV Spring', 'ZQTV Old'];
const all = () => [...past, ...upcoming];
const byName = (name: string) => all().filter((t) => t.name === name);
const converted = () => all().filter((t) => !SEEDED.includes(t.name) && !t.name.startsWith('ZQTVMAP'));
const placesText = (t: { places: TripDetail['places'] }) => t.places.map((p) => `${p.kind}:${p.code}${p.name ? `:${p.name}` : ''}`).join(',');
const namesOf = (ids: number[]) => ids.map((id) => (Object.keys(member) as (keyof typeof member)[]).find((k) => member[k] === id)).join(',');

describe.skipIf(!ON_CONVERSION_DB)('TV1a conversion (b8_tv1a_conv only)', () => {
  beforeAll(async () => {
    for (const m of ['log', 'info', 'warn', 'debug'] as const) vi.spyOn(console, m).mockImplementation(() => {});
    const fixture = (await db.query<{ n: number }>(`SELECT COUNT(*)::int AS n FROM trips WHERE name IN ('ZQTV Spring', 'ZQTV Old')`)).rows[0].n;
    if (fixture !== 2) throw new Error('this database does not hold the TV1a conversion fixture; run block C first (acceptance #6)');
    for (const k of Object.keys(member) as (keyof typeof member)[]) {
      member[k] = (await db.query<{ id: number }>('SELECT id FROM household_members WHERE display_name = $1', [`ZQTV ${k}`])).rows[0].id;
    }
    auth = await conversionAuth('zqtv conversion');
    // The store reads, as the owner (places and members are the same for every viewer; only money differs).
    past = TripListResponseSchema.parse(await listTrips(auth.ownerId, 'past')).trips;
    upcoming = TripListResponseSchema.parse(await listTrips(auth.ownerId, 'upcoming')).trips;
    const req = new NextRequest(`${ORIGIN}/api/v1/travel/map`, { headers: { host: 'localhost:3000', authorization: `Bearer ${auth.read.bearer}` } });
    const r = await mapRoute.GET(req);
    expect(r.status).toBe(200);
    map = apiSuccessResponseSchema(TravelMapResponseSchema).parse(await r.json()).data;
  }, 60_000);
  afterAll(async () => {
    await releaseConversionAuth(auth);
    vi.restoreAllMocks();
  });

  describe('TV1-V1 the names and kinds of the converted items', () => {
    it('nine items were converted, with exactly the fixture\'s names', () => {
      expect(converted().map((t) => t.name).sort()).toEqual(
        ['France', 'Germany', 'Italy', 'Japan', 'Japan', 'Kyoto, Japan', 'Texas', 'United Kingdom', 'Yellowstone'].sort());
    });

    it('each name is the label of its one place, and the place has the right kind', () => {
      const expected: Record<string, string[]> = {
        France: ['country:FR'], Germany: ['country:DE'], Italy: ['country:IT'], Japan: ['country:JP', 'country:JP'],
        'Kyoto, Japan': ['country:JP:Kyoto'], Texas: ['state:TX'], 'United Kingdom': ['country:GB'], Yellowstone: ['park:yell'],
      };
      for (const [name, places] of Object.entries(expected)) {
        expect(byName(name).map(placesText), name).toEqual(places);
        for (const t of byName(name)) expect(travelPlaceLabel(t.places[0]), name).toBe(name);
      }
    });

    it('country DE is Germany, not Delaware', () => {
      const [germany] = byName('Germany');
      expect(germany.places).toEqual([{ kind: 'country', code: 'DE' }]);
      expect(travelPlaceLabel({ kind: 'state', code: 'DE' })).toBe('Delaware');
    });

    it('the visit items carry the year of the visit, the undated one no period, and the plan items their date', () => {
      const period = (name: string) => byName(name).map((t) => `${t.precision ?? '-'}:${t.start ?? '-'}:${t.periodLabel}`).sort();
      expect(period('Japan')).toEqual(['-:-:Date unknown', 'year:2019:2019']);
      expect(period('United Kingdom')).toEqual(['year:1984:1984']);
      expect(period('Texas')).toEqual(['year:2023:2023']);
      expect(period('Yellowstone')).toEqual(['year:2021:2021']);
      expect(period('Italy')).toEqual(['month:2099-05:May 2099']);
      expect(period('Kyoto, Japan')).toEqual(['day:2099-07-01:Jul 1, 2099']);
      expect(period('Germany')).toEqual(['day:2020-03-01:Mar 1, 2020']);
    });

    it('members who share a place and a year are on one item; members with another year are on another', () => {
      const japan = byName('Japan');
      expect(japan.map((t) => `${t.start ?? '-'}:${namesOf(t.memberIds)}`).sort()).toEqual(['-:Cy,Dee', '2019:Ann,Bob']);
      expect(namesOf(byName('Italy')[0].memberIds)).toBe('Ann,Bob');
      expect(namesOf(byName('Kyoto, Japan')[0].memberIds)).toBe('Bob');
    });

    it('every converted item is free of money: no budget, no line, no charge', () => {
      for (const t of converted()) {
        expect([t.budget, t.estimate, t.actual, t.chargeCount, t.lineCount], t.name).toEqual([null, '0.00', '0.00', 0, 0]);
      }
    });
  });

  describe('TV1-V2 the undated item', () => {
    it('is the last of ?tab=past, after every dated past item', () => {
      const last = past[past.length - 1];
      expect([last.name, last.periodLabel]).toEqual(['Japan', TRIP_UNDATED_LABEL]);
      expect(past.slice(0, -1).every((t) => t.periodStart !== null)).toBe(true);
    });

    it('is the only undated item, and is not upcoming', () => {
      expect(all().filter((t) => t.periodStart === null)).toHaveLength(1);
      expect(upcoming.filter((t) => t.periodStart === null)).toEqual([]);
    });
  });

  describe('TV1-V3 ZQTV Spring, the trip two plans were linked to', () => {
    let spring: TripDetail;
    beforeAll(async () => {
      const id = byName('ZQTV Spring')[0].id;
      spring = TripDetailSchema.parse(await tripDetail(auth!.ownerId, id));
    });

    it('gained places country MX then state CA, in the fixed order, and state CA is California', () => {
      expect(spring.places).toEqual([{ kind: 'country', code: 'MX' }, { kind: 'state', code: 'CA' }]);
      expect(spring.places.map(travelPlaceLabel)).toEqual(['Mexico', 'California']);
    });

    it('gained members Ann and Cy', () => {
      expect(namesOf(spring.memberIds)).toBe('Ann,Cy');
    });

    it('kept every other field as seeded', () => {
      expect({
        name: spring.name, note: spring.note, precision: spring.precision, start: spring.start, end: spring.end,
        budget: spring.budget, went: spring.went, needsConfirm: spring.needsConfirm, tab: spring.tab,
        lines: spring.lines.map((l) => [l.kind, l.label, l.estimate, l.actual, l.chargeCount]),
        actual: spring.actual, chargeCount: spring.chargeCount,
      }).toEqual({
        name: 'ZQTV Spring', note: null, precision: 'day', start: '2099-06-08', end: '2099-06-14',
        budget: '100.00', went: false, needsConfirm: false, tab: 'upcoming',
        lines: [['hotel', 'ZQTV Hotel', '50.00', '20.00', 1]],
        actual: '20.00', chargeCount: 1,
      });
    });

    it('ZQTV Old gained nothing', () => {
      const old = byName('ZQTV Old')[0];
      expect([old.places, old.memberIds, old.went, old.needsConfirm, old.periodLabel, old.tab]).toEqual([[], [], false, false, 'March 2024', 'past']);
    });
  });

  describe('TV1-V4 the visit of the current year', () => {
    it('France has went, is on Past, and is visited for Cy, not planned', async () => {
      const [france] = byName('France');
      expect([france.went, france.tab, france.precision]).toEqual([true, 'past', 'year']);
      const current = (await db.query<{ y: string }>(`SELECT to_char(CURRENT_DATE, 'YYYY') AS y`)).rows[0].y;
      expect(france.start).toBe(current);
      expect(map.facts.filter((f) => f.code === 'FR').map((f) => `${namesOf([f.memberId])}:${f.status}`)).toEqual(['Cy:visited']);
    });

    it('France is the only went item', () => {
      expect(all().filter((t) => t.went).map((t) => t.name)).toEqual(['France']);
    });
  });

  describe('TV1-V4b the unanswered past plan', () => {
    it('Germany is pending, on Upcoming and absent from Past', () => {
      expect(upcoming.filter((t) => t.name === 'Germany').map((t) => [t.needsConfirm, t.went, t.tab])).toEqual([[true, false, 'upcoming']]);
      expect(past.map((t) => t.name)).not.toContain('Germany');
      expect(all().filter((t) => t.needsConfirm).map((t) => t.name)).toEqual(['Germany']);
    });

    it('DE is planned for Bob, not visited', () => {
      expect(map.facts.filter((f) => f.kind === 'country' && f.code === 'DE').map((f) => `${namesOf([f.memberId])}:${f.status}`)).toEqual(['Bob:planned']);
    });
  });

  describe('TV1-V5 orphans', () => {
    it('no item and no map fact names ZZ', () => {
      expect(all().filter((t) => t.places.some((p) => p.code === 'ZZ'))).toEqual([]);
      expect(map.facts.filter((f) => f.code === 'ZZ')).toEqual([]);
    });
  });

  describe('TV1-V6 the map of the fixture', () => {
    it('per-member visited counts, stated literally from the fixture', () => {
      const counts = Object.fromEntries((Object.keys(member) as (keyof typeof member)[]).map((k) => [k, map.members.find((m) => m.id === member[k])!.counts]));
      expect(counts).toEqual({
        Ann: { countries: 1, states: 1, parks: 0 },
        Bob: { countries: 2, states: 0, parks: 1 },
        Cy: { countries: 2, states: 0, parks: 0 },
        Dee: { countries: 1, states: 0, parks: 0 },
      });
    });

    // In the map's own order: member id (the seed inserts Ann, Bob, Cy, Dee in that order, so their ids ascend), then kind
    // (country, state, park), then code, then visited before planned.
    it('every fact of the fixture members, with its item\'s label; Kyoto counts and pins as Japan', () => {
      const ids = new Set(Object.values(member));
      const facts = map.facts.filter((f) => ids.has(f.memberId)).map((f) => `${namesOf([f.memberId])}:${f.kind}:${f.code}:${f.status}:${f.label ?? 'null'}`);
      expect(facts).toEqual([
        'Ann:country:IT:planned:May 2099',
        'Ann:country:JP:visited:2019',
        'Ann:country:MX:planned:Jun 8 – Jun 14, 2099',
        'Ann:state:CA:planned:Jun 8 – Jun 14, 2099',
        'Ann:state:TX:visited:2023',
        'Bob:country:DE:planned:Mar 1, 2020',
        'Bob:country:GB:visited:1984',
        'Bob:country:IT:planned:May 2099',
        'Bob:country:JP:visited:2019',
        'Bob:country:JP:planned:Jul 1, 2099',
        'Bob:park:yell:visited:2021',
        `Cy:country:FR:visited:${byName('France')[0].periodLabel}`,
        'Cy:country:JP:visited:null',
        'Cy:country:MX:planned:Jun 8 – Jun 14, 2099',
        'Cy:state:CA:planned:Jun 8 – Jun 14, 2099',
        'Dee:country:JP:visited:null',
      ]);
    });
  });
});
