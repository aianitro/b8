// FW1 contract tests, cases FW1-C1 to FW1-C9 (plan/tasks/FW1-fare-watch/SPEC.md). Pure: no database, no network, no
// clock. Every date and every `today` below is a literal string. Airports are ATL, JFK, HND, NRT; names are generic.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  FARE_CAP_DEFAULT,
  FARE_CAP_MAX,
  FARE_DEAL_KINDS,
  FARE_HISTORY_LIMIT,
  FARE_HORIZON_DAYS,
  FARE_MAX_PRICE,
  FareAlertDealSchema,
  FareCheckSchema,
  FareDealSchema,
  FareSettingsRequestSchema,
  FareSettingsResponseSchema,
  FareSummariesSchema,
  FareSummarySchema,
  FareWatchSchema,
  FareWatchDeleteResponseSchema,
  FareWatchDetailResponseSchema,
  FareWatchRequestSchema,
  FareWatchResponseSchema,
  decideFareDeals,
  fareAddDays,
  fareCadenceDays,
  fareCheckDue,
  fareDaysBetween,
  fareDealKinds,
  fareDealPhrase,
  fareIsLowLevel,
  fareSearchKey,
  fareSearchUrl,
  formatFarePrice,
  normalizeFareAirport,
  parseFareCap,
  parseSerpResponse,
  planFareSearches,
} from './fares';
import type { FareDealCheck, FareDealInput, FareDealKind, FareOpenDeal, FarePriorPrice } from './fares';
import { LoyaltySegmentCreateRequestSchema } from './loyalty';

function fixture(name: string): unknown {
  const url = new URL(`../../apps/web/lib/fares/fixtures/${name}.json`, import.meta.url);
  return JSON.parse(readFileSync(fileURLToPath(url), 'utf8'));
}

// ─── FW1-C1 airport rule ─────────────────────────────────────────────────────────────────────

const CANDIDATES: unknown[] = [
  'ATL', ' atl ', 'jfk', 'AT', 'ATLA', 'A1L', 'ÅTL', '', '   ', 123, null, undefined, 'a b', 'A-L', ' JFK\n', 'ab', 'zzz', 'Hnd',
];

const SEGMENT_BASE = {
  membershipId: 1,
  confirmationCode: 'ABC1234',
  flightDate: '2031-05-03',
  destination: 'QQQ',
  carrier: 'ZZ',
  flightNumber: '12',
  state: 'booked',
  award: null,
};

describe('FW1-C1 airport rule', () => {
  it('the loyalty segment base body is itself valid (so the comparison below means something)', () => {
    expect(LoyaltySegmentCreateRequestSchema.safeParse({ ...SEGMENT_BASE, origin: 'ATL' }).success).toBe(true);
  });

  it.each([
    ['ATL', 'ATL'],
    [' atl ', 'ATL'],
    ['jfk', 'JFK'],
    ['Hnd', 'HND'],
  ])('accepts %j and returns %j', (input, stored) => {
    expect(normalizeFareAirport(input)).toBe(stored);
  });

  it.each([['AT'], ['ATLA'], ['A1L'], ['ÅTL'], [''], [123], [null], [undefined], ['A L']])('refuses %j', (input) => {
    expect(normalizeFareAirport(input)).toBeNull();
  });

  it('accepts and rejects exactly what a loyalty flight origin accepts and rejects', () => {
    for (const candidate of CANDIDATES) {
      const loyalty = LoyaltySegmentCreateRequestSchema.safeParse({ ...SEGMENT_BASE, origin: candidate });
      const fare = normalizeFareAirport(candidate);
      expect(fare !== null, `candidate ${JSON.stringify(candidate)}`).toBe(loyalty.success);
      if (loyalty.success) expect(fare).toBe(loyalty.data.origin);
    }
  });
});

// ─── FW1-C2 settings ─────────────────────────────────────────────────────────────────────────

describe('FW1-C2 settings request and answer', () => {
  it.each([[['ATL']], [['atl', 'JFK']], [['AAA', 'BBB', 'CCC', 'DDD', 'EEE', 'FFF']]])('accepts %j', (homeAirports) => {
    expect(FareSettingsRequestSchema.safeParse({ homeAirports }).success).toBe(true);
  });

  it('stores the normalised form', () => {
    expect(FareSettingsRequestSchema.parse({ homeAirports: [' atl', 'jfk '] }).homeAirports).toEqual(['ATL', 'JFK']);
  });

  it.each([
    [[]],
    [['AAA', 'BBB', 'CCC', 'DDD', 'EEE', 'FFF', 'GGG']],
    [['ATL', 'ATL']],
    [['atl', 'ATL']],
    ['ATL'],
    [['AT']],
    [[1]],
  ])('refuses %j', (homeAirports) => {
    expect(FareSettingsRequestSchema.safeParse({ homeAirports }).success).toBe(false);
  });

  it('refuses an extra key and a missing key', () => {
    expect(FareSettingsRequestSchema.safeParse({ homeAirports: ['ATL'], x: 1 }).success).toBe(false);
    expect(FareSettingsRequestSchema.safeParse({}).success).toBe(false);
  });

  const ANSWER = { homeAirports: [], configured: false, month: '2031-05', used: 0, cap: 200 };

  it('accepts an answer with no airports and configured false', () => {
    expect(FareSettingsResponseSchema.safeParse(ANSWER).success).toBe(true);
  });

  it.each([
    [{ used: -1 }],
    [{ month: '2031-5' }],
    [{ month: '2031-13' }],
    [{ month: '2031-05-01' }],
    [{ cap: 5001 }],
    [{ cap: -1 }],
    [{ homeAirports: ['atl'] }],
    [{ apiKey: 'x' }],
    [{ key: 'x' }],
    [{ serpapi: 'x' }],
  ])('refuses an answer altered by %j', (patch) => {
    expect(FareSettingsResponseSchema.safeParse({ ...ANSWER, ...patch }).success).toBe(false);
  });
});

// ─── FW1-C3 watch request ────────────────────────────────────────────────────────────────────

describe('FW1-C3 watch request', () => {
  it('defaults nights to 7 and targetPrice to null', () => {
    const parsed = FareWatchRequestSchema.parse({ destinations: ['NRT'] });
    expect(parsed).toEqual({ destinations: ['NRT'], nights: 7, targetPrice: null });
  });

  it('normalises and keeps the order given', () => {
    expect(FareWatchRequestSchema.parse({ destinations: ['hnd', ' nrt'] }).destinations).toEqual(['HND', 'NRT']);
  });

  it.each([[1], [60], [7]])('accepts nights %j', (nights) => {
    expect(FareWatchRequestSchema.parse({ destinations: ['NRT'], nights }).nights).toBe(nights);
  });

  it.each([[1], [99999], [450]])('accepts targetPrice %j', (targetPrice) => {
    expect(FareWatchRequestSchema.parse({ destinations: ['NRT'], targetPrice }).targetPrice).toBe(targetPrice);
  });

  it('accepts an explicit null target', () => {
    expect(FareWatchRequestSchema.parse({ destinations: ['NRT'], targetPrice: null }).targetPrice).toBeNull();
  });

  it.each([[0], [61], [7.5], ['7'], [-1], [null]])('refuses nights %j', (nights) => {
    expect(FareWatchRequestSchema.safeParse({ destinations: ['NRT'], nights }).success).toBe(false);
  });

  it.each([[0], [-5], [100000], [450.5], ['450']])('refuses targetPrice %j', (targetPrice) => {
    expect(FareWatchRequestSchema.safeParse({ destinations: ['NRT'], targetPrice }).success).toBe(false);
  });

  it.each([
    [[]],
    [['AAA', 'BBB', 'CCC', 'DDD', 'EEE', 'FFF', 'GGG']],
    [['NRT', 'nrt']],
    [['NR']],
    [['N1T']],
    ['NRT'],
  ])('refuses destinations %j', (destinations) => {
    expect(FareWatchRequestSchema.safeParse({ destinations }).success).toBe(false);
  });

  it('refuses an extra key and a missing destinations key', () => {
    expect(FareWatchRequestSchema.safeParse({ destinations: ['NRT'], x: 1 }).success).toBe(false);
    expect(FareWatchRequestSchema.safeParse({}).success).toBe(false);
  });

  it('answers a stored watch and a delete answer', () => {
    expect(
      FareWatchResponseSchema.safeParse({ watch: { tripId: 3, destinations: ['NRT'], nights: 7, targetPrice: null } }).success,
    ).toBe(true);
    expect(FareWatchDeleteResponseSchema.safeParse({ removed: false }).success).toBe(true);
    expect(FareWatchDeleteResponseSchema.safeParse({ removed: 'no' }).success).toBe(false);
  });
});

// ─── FW1-C4 day arithmetic ───────────────────────────────────────────────────────────────────

describe('FW1-C4 day arithmetic', () => {
  it.each([
    ['2028-02-26', 7, '2028-03-04'],
    ['2027-02-26', 7, '2027-03-05'],
    ['2027-12-28', 7, '2028-01-04'],
    ['2100-02-28', 1, '2100-03-01'],
    ['2028-02-28', 1, '2028-02-29'],
    ['2027-12-01', 60, '2028-01-30'],
    ['2027-12-31', 60, '2028-02-29'],
    ['2027-03-10', 0, '2027-03-10'],
    ['2028-03-01', -1, '2028-02-29'],
    ['2027-03-01', -1, '2027-02-28'],
    ['2031-05-03', 7, '2031-05-10'],
  ])('%s plus %i is %s', (date, days, expected) => {
    expect(fareAddDays(date, days)).toBe(expected);
  });

  it('does not change its input', () => {
    const date = '2028-02-26';
    fareAddDays(date, 7);
    expect(date).toBe('2028-02-26');
  });

  it.each([['2027-02-30'], ['2027-04'], ['x'], ['2027-2-3'], [' 2027-02-03']])('refuses the date %j', (date) => {
    expect(() => fareAddDays(date, 1)).toThrow(RangeError);
  });

  it.each([[1.5], [Number.NaN], [Number.POSITIVE_INFINITY]])('refuses days %j', (days) => {
    expect(() => fareAddDays('2027-02-03', days)).toThrow(RangeError);
  });

  it('counts days between two days, across a leap day and a year end', () => {
    expect(fareDaysBetween('2027-03-10', '2027-03-11')).toBe(1);
    expect(fareDaysBetween('2027-03-10', '2027-03-10')).toBe(0);
    expect(fareDaysBetween('2027-03-10', '2028-03-10')).toBe(366);
    expect(fareDaysBetween('2027-12-31', '2028-01-01')).toBe(1);
    expect(fareDaysBetween('2027-03-11', '2027-03-10')).toBe(-1);
  });

  it('round-trips: adding the difference gives the later day', () => {
    expect(fareAddDays('2027-03-10', fareDaysBetween('2027-03-10', '2030-11-23'))).toBe('2030-11-23');
  });
});

// ─── FW1-C5 planner ──────────────────────────────────────────────────────────────────────────

const PLAN = {
  today: '2027-03-10',
  planDate: '2027-04-05',
  nights: 7,
  members: 2,
  homeAirports: ['JFK', 'ATL'],
  destinations: ['NRT', 'HND'],
};

describe('FW1-C5 planner', () => {
  it('a day plan yields one search with its return and its key', () => {
    const plan = planFareSearches(PLAN);
    expect(plan.overlap).toBe(false);
    expect(plan.searches).toEqual([
      {
        outboundDate: '2027-04-05',
        returnDate: '2027-04-12',
        adults: 2,
        departureIds: 'ATL,JFK',
        arrivalIds: 'HND,NRT',
        daysToOutbound: 26,
        searchKey: '2027-04-05|2027-04-12|2|ATL,JFK|HND,NRT',
      },
    ]);
  });

  it.each([['2027-03-10'], ['2027-03-09'], ['2027-01-01']])('a day plan on %s (today or earlier) yields none', (planDate) => {
    expect(planFareSearches({ ...PLAN, planDate }).searches).toEqual([]);
  });

  it('a month plan of the current month keeps only the dates after today', () => {
    const dates = planFareSearches({ ...PLAN, planDate: '2027-03' }).searches.map((s) => s.outboundDate);
    expect(dates).toEqual(['2027-03-14', '2027-03-21']);
    expect(planFareSearches({ ...PLAN, planDate: '2027-03' }).searches.map((s) => s.returnDate)).toEqual([
      '2027-03-21',
      '2027-03-28',
    ]);
  });

  it('a future month plan yields the 7th, 14th and 21st', () => {
    const dates = planFareSearches({ ...PLAN, planDate: '2027-04' }).searches.map((s) => s.outboundDate);
    expect(dates).toEqual(['2027-04-07', '2027-04-14', '2027-04-21']);
  });

  it('a month plan of a past month yields none', () => {
    expect(planFareSearches({ ...PLAN, planDate: '2027-02' }).searches).toEqual([]);
  });

  it('a month plan beyond the horizon yields none', () => {
    expect(planFareSearches({ ...PLAN, planDate: '2028-03' }).searches).toEqual([]);
  });

  it('a month plan straddling the horizon keeps the dates up to 330 days (330 in, 337 out)', () => {
    const plan = planFareSearches({ ...PLAN, today: '2027-03-21', planDate: '2028-02' });
    expect(plan.searches.map((s) => s.outboundDate)).toEqual(['2028-02-07', '2028-02-14']);
    expect(plan.searches.map((s) => s.daysToOutbound)).toEqual([323, 330]);
  });

  it('a day exactly 330 days out is searched and 331 is not', () => {
    expect(FARE_HORIZON_DAYS).toBe(330);
    const edge = fareAddDays('2027-03-10', 330);
    expect(edge).toBe('2028-02-03');
    expect(planFareSearches({ ...PLAN, planDate: edge }).searches.map((s) => s.daysToOutbound)).toEqual([330]);
    expect(planFareSearches({ ...PLAN, planDate: fareAddDays('2027-03-10', 331) }).searches).toEqual([]);
  });

  it('tomorrow is searched (1 day out)', () => {
    expect(planFareSearches({ ...PLAN, planDate: '2027-03-11' }).searches.map((s) => s.daysToOutbound)).toEqual([1]);
  });

  it('adults is the member count clamped to 1 to 9', () => {
    expect(planFareSearches({ ...PLAN, members: 12 }).searches[0]?.adults).toBe(9);
    expect(planFareSearches({ ...PLAN, members: 0 }).searches[0]?.adults).toBe(1);
    expect(planFareSearches({ ...PLAN, members: 3 }).searches[0]?.adults).toBe(3);
  });

  it('removes a destination from the departure ids', () => {
    const plan = planFareSearches({ ...PLAN, destinations: ['JFK', 'NRT'] });
    expect(plan.searches[0]?.departureIds).toBe('ATL');
    expect(plan.searches[0]?.arrivalIds).toBe('JFK,NRT');
  });

  it('reports overlap, and no search, when every home airport is also a destination', () => {
    const plan = planFareSearches({ ...PLAN, homeAirports: ['ATL', 'JFK'], destinations: ['JFK', 'ATL'] });
    expect(plan).toEqual({ overlap: true, searches: [] });
  });

  it('with no home airport there is nothing to search and no overlap', () => {
    expect(planFareSearches({ ...PLAN, homeAirports: [] })).toEqual({ overlap: false, searches: [] });
  });

  it('the input order of the airports and repeats do not change the key', () => {
    const a = planFareSearches(PLAN).searches[0]?.searchKey;
    const b = planFareSearches({ ...PLAN, homeAirports: ['ATL', 'JFK', 'ATL'], destinations: ['HND', 'NRT'] }).searches[0]?.searchKey;
    expect(a).toBe(b);
  });

  it('the key has the exact outbound|return|adults|departureIds|arrivalIds form', () => {
    expect(
      fareSearchKey({ outboundDate: '2031-05-03', returnDate: '2031-05-10', adults: 2, departureIds: 'ATL,JFK', arrivalIds: 'HND,NRT' }),
    ).toBe('2031-05-03|2031-05-10|2|ATL,JFK|HND,NRT');
  });

  it('editing nights changes the key', () => {
    const a = planFareSearches(PLAN).searches[0]?.searchKey;
    const b = planFareSearches({ ...PLAN, nights: 8 }).searches[0]?.searchKey;
    expect(a).not.toBe(b);
  });

  it.each([[0], [61], [7.5]])('refuses nights %j with RangeError', (nights) => {
    expect(() => planFareSearches({ ...PLAN, nights })).toThrow(RangeError);
  });

  it('refuses a malformed today, plan date or airport code', () => {
    expect(() => planFareSearches({ ...PLAN, today: '2027-03' })).toThrow(RangeError);
    expect(() => planFareSearches({ ...PLAN, planDate: 'soon' })).toThrow(RangeError);
    expect(() => planFareSearches({ ...PLAN, homeAirports: ['atl'] })).toThrow(RangeError);
  });
});

// ─── FW1-C6 cadence ──────────────────────────────────────────────────────────────────────────

describe('FW1-C6 cadence', () => {
  it.each([[1], [14], [15], [60], [61], [330]])('no attempt yet is due at d=%i', (d) => {
    expect(fareCheckDue(d, null)).toBe(true);
  });

  it.each([[0], [-1], [-30]])('d=%i is never due, even with no attempt', (d) => {
    expect(fareCheckDue(d, null)).toBe(false);
    expect(fareCheckDue(d, 100)).toBe(false);
  });

  it.each([
    [1, 0, false],
    [1, 1, true],
    [14, 0, false],
    [14, 1, true],
    [15, 2, false],
    [15, 3, true],
    [60, 2, false],
    [60, 3, true],
    [61, 6, false],
    [61, 7, true],
    [300, 6, false],
    [300, 7, true],
    [300, 30, true],
  ])('d=%i with %i days since the last attempt is due %j', (d, since, due) => {
    expect(fareCheckDue(d, since)).toBe(due);
  });

  it('names the band for each d', () => {
    expect(fareCadenceDays(0)).toBeNull();
    expect(fareCadenceDays(14)).toBe(1);
    expect(fareCadenceDays(15)).toBe(3);
    expect(fareCadenceDays(60)).toBe(3);
    expect(fareCadenceDays(61)).toBe(7);
  });

  it('refuses a non-integer argument', () => {
    expect(() => fareCheckDue(1.5, 1)).toThrow(RangeError);
    expect(() => fareCheckDue(5, 1.5)).toThrow(RangeError);
  });

  it('parses the monthly cap', () => {
    expect(FARE_CAP_DEFAULT).toBe(200);
    expect(parseFareCap(undefined)).toBe(200);
    expect(parseFareCap('')).toBe(200);
    expect(parseFareCap('  ')).toBe(200);
    expect(parseFareCap('abc')).toBe(200);
    expect(parseFareCap('-3')).toBe(200);
    expect(parseFareCap('12.5')).toBe(200);
    expect(parseFareCap('0')).toBe(0);
    expect(parseFareCap('12')).toBe(12);
    expect(parseFareCap(' 12 ')).toBe(12);
    expect(parseFareCap('9999')).toBe(FARE_CAP_MAX);
    expect(parseFareCap('99999999999999999999')).toBe(FARE_CAP_MAX);
  });
});

// ─── FW1-C7 parser ───────────────────────────────────────────────────────────────────────────

describe('FW1-C7 parser', () => {
  it('reads the OK fixture: lowest price, its airlines and stops, the rating and the typical range', () => {
    expect(parseSerpResponse(fixture('google-flights-ok'))).toEqual({
      status: 'ok',
      price: 700,
      airlines: 'ZQFW1 Air, ZQFW1 Wings',
      stops: 1,
      priceLevel: 'low',
      typicalLow: 800,
      typicalHigh: 1200,
    });
  });

  it('reads the no-insights fixture: a price, no rating, no range, stops from the legs', () => {
    expect(parseSerpResponse(fixture('google-flights-no-insights'))).toEqual({
      status: 'ok',
      price: 600,
      airlines: 'ZQFW1 Air',
      stops: 0,
      priceLevel: null,
      typicalLow: null,
      typicalHigh: null,
    });
  });

  it('reads the odd-prices fixture: only the lowest valid whole price, never a rounded one', () => {
    expect(parseSerpResponse(fixture('google-flights-odd-prices'))).toEqual({
      status: 'ok',
      price: 640,
      airlines: 'ZQFW1 Wings',
      stops: 0,
      priceLevel: null,
      typicalLow: null,
      typicalHigh: null,
    });
  });

  it('gives empty when no price is valid', () => {
    const body = { best_flights: [{ price: '450' }, { price: 450.5 }, { price: 0 }, { price: -1 }, { price: 100000 }, { price: null }] };
    expect(parseSerpResponse(body)).toEqual({ status: 'empty' });
  });

  it('the empty fixture is empty', () => {
    expect(parseSerpResponse(fixture('google-flights-empty'))).toEqual({ status: 'empty' });
  });

  it('the error fixture is failed api_error and never returns its text', () => {
    const result = parseSerpResponse(fixture('google-flights-error'));
    expect(result).toEqual({ status: 'failed', failure: 'api_error' });
    expect(JSON.stringify(result)).not.toContain('fabricated');
  });

  it('an error text wins even when flights are present', () => {
    expect(parseSerpResponse({ error: 'x', best_flights: [{ price: 500 }] })).toEqual({ status: 'failed', failure: 'api_error' });
  });

  it('an error that is not text is ignored', () => {
    expect(parseSerpResponse({ error: {}, best_flights: [{ price: 500 }] }).status).toBe('ok');
  });

  it.each([['text'], [[]], [null], [7], [undefined], [true]])('a body of %j is failed bad_body', (body) => {
    expect(parseSerpResponse(body)).toEqual({ status: 'failed', failure: 'bad_body' });
  });

  it('does not throw when a flights list is an object, a string or null', () => {
    expect(parseSerpResponse({ best_flights: { price: 5 } })).toEqual({ status: 'empty' });
    expect(parseSerpResponse({ best_flights: 'x', other_flights: null })).toEqual({ status: 'empty' });
    expect(parseSerpResponse({ best_flights: [null, 3, 'x', []] })).toEqual({ status: 'empty' });
  });

  it('works with only other_flights, and with only best_flights', () => {
    expect(parseSerpResponse({ other_flights: [{ price: 420 }] })).toMatchObject({ status: 'ok', price: 420 });
    expect(parseSerpResponse({ best_flights: [{ price: 430 }] })).toMatchObject({ status: 'ok', price: 430 });
  });

  it('two options at the same price keep the first, best_flights before other_flights', () => {
    const body = {
      best_flights: [{ price: 500, flights: [{ airline: 'First Air' }] }],
      other_flights: [{ price: 500, flights: [{ airline: 'Second Air' }] }],
    };
    expect(parseSerpResponse(body)).toMatchObject({ airlines: 'First Air' });
    const same = { best_flights: [{ price: 500, flights: [{ airline: 'A Air' }] }, { price: 500, flights: [{ airline: 'B Air' }] }] };
    expect(parseSerpResponse(same)).toMatchObject({ airlines: 'A Air' });
  });

  it('keeps at most three distinct airlines, trimmed, each cut to 40 characters', () => {
    const flights = [
      { airline: '  One Air ' },
      { airline: 'One Air' },
      { airline: 'Two Air' },
      { airline: 7 },
      { airline: '' },
      { airline: 'Three Air' },
      { airline: 'Four Air' },
    ];
    expect(parseSerpResponse({ best_flights: [{ price: 500, flights }] })).toMatchObject({ airlines: 'One Air, Two Air, Three Air' });
    const long = parseSerpResponse({ best_flights: [{ price: 500, flights: [{ airline: 'Z'.repeat(50) }] }] });
    expect(long).toMatchObject({ airlines: 'Z'.repeat(40) });
  });

  it('airlines is null when no leg names one', () => {
    expect(parseSerpResponse({ best_flights: [{ price: 500, flights: [{}] }] })).toMatchObject({ airlines: null });
    expect(parseSerpResponse({ best_flights: [{ price: 500 }] })).toMatchObject({ airlines: null, stops: null });
  });

  it('stops: layovers first, else legs minus one floored at zero, else null', () => {
    const two = { price: 500, layovers: [{}, {}], flights: [{}] };
    expect(parseSerpResponse({ best_flights: [two] })).toMatchObject({ stops: 2 });
    expect(parseSerpResponse({ best_flights: [{ price: 500, flights: [{}, {}, {}] }] })).toMatchObject({ stops: 2 });
    expect(parseSerpResponse({ best_flights: [{ price: 500, flights: [] }] })).toMatchObject({ stops: 0 });
    expect(parseSerpResponse({ best_flights: [{ price: 500, layovers: 'x', flights: 'y' }] })).toMatchObject({ stops: null });
  });

  it.each([
    [[800, 1200, 1500]],
    [[1200, 800]],
    ['800-1200'],
    [[800]],
    [['800', '1200']],
    [[800, 1200.5]],
    [[0, 1200]],
    [{ low: 800, high: 1200 }],
  ])('typical_price_range %j gives no range', (range) => {
    const body = { best_flights: [{ price: 500 }], price_insights: { typical_price_range: range } };
    expect(parseSerpResponse(body)).toMatchObject({ typicalLow: null, typicalHigh: null });
  });

  it('accepts an equal typical pair', () => {
    const body = { best_flights: [{ price: 500 }], price_insights: { typical_price_range: [800, 800] } };
    expect(parseSerpResponse(body)).toMatchObject({ typicalLow: 800, typicalHigh: 800 });
  });

  it('keeps the rating trimmed and as received, and drops what is not usable', () => {
    const level = (price_level: unknown) =>
      parseSerpResponse({ best_flights: [{ price: 500 }], price_insights: { price_level } });
    expect(level(' Low ')).toMatchObject({ priceLevel: 'Low' });
    expect(level('typical')).toMatchObject({ priceLevel: 'typical' });
    expect(level('')).toMatchObject({ priceLevel: null });
    expect(level('   ')).toMatchObject({ priceLevel: null });
    expect(level(5)).toMatchObject({ priceLevel: null });
    expect(level('x'.repeat(21))).toMatchObject({ priceLevel: null });
    expect(level('x'.repeat(20))).toMatchObject({ priceLevel: 'x'.repeat(20) });
  });

  it('A3a: stops above 9 are null, nine is kept (layovers and legs)', () => {
    const stops = (option: Record<string, unknown>) => parseSerpResponse({ best_flights: [{ price: 500, ...option }] });
    expect(stops({ layovers: Array.from({ length: 10 }, () => ({})) })).toMatchObject({ status: 'ok', stops: null });
    expect(stops({ layovers: Array.from({ length: 9 }, () => ({})) })).toMatchObject({ stops: 9 });
    expect(stops({ flights: Array.from({ length: 11 }, () => ({})) })).toMatchObject({ stops: null });
    expect(stops({ flights: Array.from({ length: 10 }, () => ({})) })).toMatchObject({ stops: 9 });
  });

  it('A3a: U+0000 is removed from an airline name before trimming and cutting', () => {
    const airlines = (...names: string[]) =>
      parseSerpResponse({ best_flights: [{ price: 500, flights: names.map((airline) => ({ airline })) }] });
    expect(airlines('ZQ\u0000FW1 Air')).toMatchObject({ airlines: 'ZQFW1 Air' });
    expect(airlines('\u0000')).toMatchObject({ airlines: null });
    expect(airlines('\u0000', 'ZQFW1 Wings')).toMatchObject({ airlines: 'ZQFW1 Wings' });
    expect(airlines(' \u0000 One Air\u0000 ')).toMatchObject({ airlines: 'One Air' });
  });

  it('A3a: U+0000 is removed from the price level, which still counts as low', () => {
    const level = (price_level: unknown) =>
      parseSerpResponse({ best_flights: [{ price: 500 }], price_insights: { price_level } });
    const parsed = level('lo\u0000w');
    expect(parsed).toMatchObject({ priceLevel: 'low' });
    expect(fareIsLowLevel(parsed.status === 'ok' ? parsed.priceLevel : null)).toBe(true);
    expect(level('\u0000')).toMatchObject({ priceLevel: null });
  });

  it('does not throw when price_insights is a list, null or text', () => {
    for (const price_insights of [[], null, 'x', 5]) {
      expect(parseSerpResponse({ best_flights: [{ price: 500 }], price_insights })).toMatchObject({ status: 'ok', priceLevel: null });
    }
  });
});

// ─── FW1-C8 deal decision ────────────────────────────────────────────────────────────────────

const KEY = 'k1';

function ok(price: number, priceLevel: string | null = null, searchKey = KEY): FareDealCheck {
  return { searchKey, status: 'ok', price, priceLevel };
}

function input(over: {
  check?: FareDealCheck;
  prior?: FarePriorPrice[];
  targetPrice?: number | null;
  openDeals?: FareOpenDeal[];
}): FareDealInput {
  return {
    check: over.check ?? ok(600),
    prior: over.prior ?? [],
    targetPrice: over.targetPrice ?? null,
    openDeals: over.openDeals ?? [],
  };
}

const priorOf = (...prices: number[]): FarePriorPrice[] => prices.map((price) => ({ searchKey: KEY, price }));
const openOf = (kind: FareDealKind, price: number, searchKey = KEY): FareOpenDeal => ({ searchKey, kind, price });

describe('FW1-C8 deal decision', () => {
  it('lists the kinds in the fixed order', () => {
    expect([...FARE_DEAL_KINDS]).toEqual(['target', 'new_low', 'price_level']);
  });

  it('no target never holds the target rule', () => {
    expect(fareDealKinds(input({ check: ok(1), targetPrice: null }))).toEqual([]);
  });

  it('the target rule is strictly below', () => {
    expect(fareDealKinds(input({ check: ok(500), targetPrice: 500 }))).toEqual([]);
    expect(fareDealKinds(input({ check: ok(499), targetPrice: 500 }))).toEqual(['target']);
    expect(fareDealKinds(input({ check: ok(501), targetPrice: 500 }))).toEqual([]);
  });

  it('the first ok check of a search never holds new_low', () => {
    expect(fareDealKinds(input({ check: ok(100), prior: [] }))).toEqual([]);
  });

  it('an equal price is not a new low, a lower one is, a higher one is not', () => {
    expect(fareDealKinds(input({ check: ok(500), prior: priorOf(500) }))).toEqual([]);
    expect(fareDealKinds(input({ check: ok(450), prior: priorOf(500, 600) }))).toEqual(['new_low']);
    expect(fareDealKinds(input({ check: ok(550), prior: priorOf(500) }))).toEqual([]);
    expect(fareDealKinds(input({ check: ok(550), prior: priorOf(500, 600) }))).toEqual([]);
  });

  it('new_low compares against the lowest earlier price, not the latest', () => {
    expect(fareDealKinds(input({ check: ok(450), prior: priorOf(300, 800) }))).toEqual([]);
  });

  it.each([['low'], ['Low'], [' low '], ['LOW']])('a rating of %j holds price_level', (level) => {
    expect(fareDealKinds(input({ check: ok(600, level) }))).toEqual(['price_level']);
    expect(fareIsLowLevel(level)).toBe(true);
  });

  it.each([['lowest'], ['medium'], ['high'], [''], ['  '], [5], [null], [undefined]])('a rating of %j does not', (level) => {
    expect(fareDealKinds(input({ check: ok(600, level as string | null) }))).toEqual([]);
    expect(fareIsLowLevel(level)).toBe(false);
  });

  it('one check can hold all three, in order', () => {
    expect(fareDealKinds(input({ check: ok(400, 'low'), prior: priorOf(500), targetPrice: 450 }))).toEqual([
      'target',
      'new_low',
      'price_level',
    ]);
    const decision = decideFareDeals(input({ check: ok(400, 'low'), prior: priorOf(500), targetPrice: 450 }));
    expect(decision.open).toEqual([
      { kind: 'target', price: 400 },
      { kind: 'new_low', price: 400 },
      { kind: 'price_level', price: 400 },
    ]);
    expect(decision.close).toEqual([]);
  });

  describe('an open target deal at the target minus 50', () => {
    const base = { targetPrice: 500, openDeals: [openOf('target', 450)] };

    it('the same price keeps it, with no new alert', () => {
      expect(decideFareDeals(input({ ...base, check: ok(450) }))).toEqual({ close: [], open: [] });
    });

    it('a lower price closes it and re-opens at the lower price', () => {
      expect(decideFareDeals(input({ ...base, check: ok(440) }))).toEqual({
        close: ['target'],
        open: [{ kind: 'target', price: 440 }],
      });
    });

    it('a higher price still below the target keeps it', () => {
      expect(decideFareDeals(input({ ...base, check: ok(470) }))).toEqual({ close: [], open: [] });
      expect(decideFareDeals(input({ ...base, check: ok(499) }))).toEqual({ close: [], open: [] });
    });

    it('a price at or above the target closes it', () => {
      expect(decideFareDeals(input({ ...base, check: ok(500) }))).toEqual({ close: ['target'], open: [] });
      expect(decideFareDeals(input({ ...base, check: ok(520) }))).toEqual({ close: ['target'], open: [] });
    });
  });

  describe('an open new_low deal', () => {
    const base = { prior: priorOf(300, 350), openDeals: [openOf('new_low', 300)] };

    it('an equal price keeps it', () => {
      expect(decideFareDeals(input({ ...base, check: ok(300) }))).toEqual({ close: [], open: [] });
    });

    it('a lower price re-opens it at the lower price', () => {
      expect(decideFareDeals(input({ ...base, check: ok(290) }))).toEqual({
        close: ['new_low'],
        open: [{ kind: 'new_low', price: 290 }],
      });
    });

    it('only a higher price closes it', () => {
      expect(decideFareDeals(input({ ...base, check: ok(310) }))).toEqual({ close: ['new_low'], open: [] });
    });
  });

  describe('an open price_level deal', () => {
    const base = { openDeals: [openOf('price_level', 400)] };

    it('the same price with the rating still low keeps it', () => {
      expect(decideFareDeals(input({ ...base, check: ok(400, 'low') }))).toEqual({ close: [], open: [] });
    });

    it('a higher price with the rating still low keeps it', () => {
      expect(decideFareDeals(input({ ...base, check: ok(420, 'low') }))).toEqual({ close: [], open: [] });
    });

    it('a lower price with the rating still low re-opens it', () => {
      expect(decideFareDeals(input({ ...base, check: ok(380, 'low') }))).toEqual({
        close: ['price_level'],
        open: [{ kind: 'price_level', price: 380 }],
      });
    });

    it('a rating that is no longer low closes it', () => {
      expect(decideFareDeals(input({ ...base, check: ok(380, 'typical') }))).toEqual({ close: ['price_level'], open: [] });
      expect(decideFareDeals(input({ ...base, check: ok(380) }))).toEqual({ close: ['price_level'], open: [] });
    });
  });

  it.each([['empty'], ['failed']] as const)('a %s check decides nothing, even with open deals', (status) => {
    const check: FareDealCheck = { searchKey: KEY, status, price: null, priceLevel: 'low' };
    const decision = decideFareDeals(
      input({ check, targetPrice: 500, prior: priorOf(300), openDeals: [openOf('target', 450), openOf('new_low', 300), openOf('price_level', 400)] }),
    );
    expect(decision).toEqual({ close: [], open: [] });
    expect(fareDealKinds(input({ check, targetPrice: 500 }))).toEqual([]);
  });

  it('two search keys never affect each other', () => {
    const decision = decideFareDeals(
      input({ check: ok(499, null, 'k1'), targetPrice: 500, openDeals: [openOf('target', 499, 'k2')] }),
    );
    expect(decision).toEqual({ close: [], open: [{ kind: 'target', price: 499 }] });
    expect(fareDealKinds(input({ check: ok(200, null, 'k1'), prior: [{ searchKey: 'k2', price: 300 }] }))).toEqual([]);
    expect(
      decideFareDeals(input({ check: ok(600, null, 'k1'), targetPrice: 500, openDeals: [openOf('target', 450, 'k2')] })),
    ).toEqual({ close: [], open: [] });
  });
});

// ─── FW1-C9 display helpers and layering ─────────────────────────────────────────────────────

describe('FW1-C9 display helpers and layering', () => {
  it.each([
    [1, '$1'],
    [400, '$400'],
    [999, '$999'],
    [1000, '$1,000'],
    [1234, '$1,234'],
    [12345, '$12,345'],
    [99999, '$99,999'],
  ])('formats %i as %s', (price, text) => {
    expect(formatFarePrice(price)).toBe(text);
  });

  it.each([[450.5], [0], [-5], [100000], [Number.NaN], ['450']])('refuses to format %j', (price) => {
    expect(() => formatFarePrice(price as number)).toThrow(RangeError);
  });

  it('builds the exact outbound link', () => {
    expect(
      fareSearchUrl({ departureIds: 'ATL,JFK', arrivalIds: 'HND,NRT', outboundDate: '2031-05-03', returnDate: '2031-05-10' }),
    ).toBe(
      'https://www.google.com/travel/flights?q=Flights%20from%20ATL%20or%20JFK%20to%20HND%20or%20NRT%20on%202031-05-03%20through%202031-05-10',
    );
  });

  it('the link holds nothing but the codes and dates', () => {
    const url = fareSearchUrl({ departureIds: 'ATL', arrivalIds: 'NRT', outboundDate: '2031-05-03', returnDate: '2031-05-10' });
    expect(url).not.toMatch(/api_key|key=/);
    expect(url).toBe('https://www.google.com/travel/flights?q=Flights%20from%20ATL%20to%20NRT%20on%202031-05-03%20through%202031-05-10');
  });

  it('refuses a malformed code list or date in the link', () => {
    expect(() => fareSearchUrl({ departureIds: 'atl', arrivalIds: 'NRT', outboundDate: '2031-05-03', returnDate: '2031-05-10' })).toThrow(RangeError);
    expect(() => fareSearchUrl({ departureIds: 'ATL, JFK', arrivalIds: 'NRT', outboundDate: '2031-05-03', returnDate: '2031-05-10' })).toThrow(RangeError);
    expect(() => fareSearchUrl({ departureIds: 'ATL', arrivalIds: 'NRT', outboundDate: '2031-02-30', returnDate: '2031-05-10' })).toThrow(RangeError);
  });

  it('each deal kind has its fixed phrase', () => {
    expect(fareDealPhrase('target')).toBe('below your target price');
    expect(fareDealPhrase('new_low')).toBe('lowest price seen for this search');
    expect(fareDealPhrase('price_level')).toBe('rated low for these dates');
  });

  it('the constants are as the spec states', () => {
    expect(FARE_CAP_DEFAULT).toBe(200);
    expect(FARE_HORIZON_DAYS).toBe(330);
    expect(FARE_MAX_PRICE).toBe(99999);
    expect(FARE_HISTORY_LIMIT).toBe(60);
  });

  const source = readFileSync(fileURLToPath(new URL('./fares.ts', import.meta.url)), 'utf8');

  it('fares.ts imports only zod and ./placePlans', () => {
    const froms = Array.from(source.matchAll(/^import[^;]*?from '([^']+)';/gm)).map((m) => m[1]);
    expect(froms.sort()).toEqual(['./placePlans', 'zod']);
  });

  it.each([
    ['new Date('],
    ['Date.now'],
    ['Date.UTC'],
    ['Intl.'],
    ['toLocale'],
    ['parseFloat'],
    ['Math.round'],
    ['toFixed'],
    ['.reduce('],
    ['console.'],
  ])('fares.ts never contains %s', (word) => {
    expect(source.includes(word)).toBe(false);
  });
});

// ─── Payload shapes ──────────────────────────────────────────────────────────────────────────

const CHECK = {
  id: 5,
  searchKey: '2031-05-03|2031-05-10|2|ATL,JFK|HND,NRT',
  outboundDate: '2031-05-03',
  returnDate: '2031-05-10',
  adults: 2,
  departureIds: 'ATL,JFK',
  arrivalIds: 'HND,NRT',
  checkedOn: '2031-04-01',
  status: 'ok',
  failure: null,
  price: 700,
  airlines: 'ZQFW1 Air',
  stops: 1,
  priceLevel: 'low',
  typicalLow: 800,
  typicalHigh: 1200,
};

describe('payload shapes', () => {
  it('accepts an ok check', () => {
    expect(FareCheckSchema.safeParse(CHECK).success).toBe(true);
  });

  it('accepts an empty and a failed check with no price', () => {
    const bare = { ...CHECK, price: null, airlines: null, stops: null, priceLevel: null, typicalLow: null, typicalHigh: null };
    expect(FareCheckSchema.safeParse({ ...bare, status: 'empty' }).success).toBe(true);
    expect(FareCheckSchema.safeParse({ ...bare, status: 'failed', failure: 'http' }).success).toBe(true);
  });

  it.each([
    [{ price: null }],
    [{ status: 'empty' }],
    [{ status: 'failed', failure: null, price: null }],
    [{ failure: 'http' }],
    [{ failure: 'boom', status: 'failed', price: null }],
    [{ returnDate: '2031-05-03' }],
    [{ typicalLow: 1300 }],
    [{ price: 0 }],
    [{ price: 100000 }],
    [{ adults: 10 }],
    [{ departureIds: 'atl' }],
    [{ errorText: 'x' }],
  ])('refuses a check altered by %j', (patch) => {
    expect(FareCheckSchema.safeParse({ ...CHECK, ...patch }).success).toBe(false);
  });

  it('accepts a deal and refuses a closed-date key', () => {
    const deal = { id: 1, kind: 'target', searchKey: 'k', price: 450, openedOn: '2031-04-01' };
    expect(FareDealSchema.safeParse(deal).success).toBe(true);
    expect(FareDealSchema.safeParse({ ...deal, closedAt: null }).success).toBe(false);
    expect(FareDealSchema.safeParse({ ...deal, kind: 'cheap' }).success).toBe(false);
  });

  it('a summary has a price and an age together, or neither', () => {
    expect(FareSummarySchema.safeParse({ price: 450, ageDays: 2, deal: true, lastFailed: false }).success).toBe(true);
    expect(FareSummarySchema.safeParse({ price: null, ageDays: null, deal: false, lastFailed: true }).success).toBe(true);
    expect(FareSummarySchema.safeParse({ price: 450, ageDays: null, deal: false, lastFailed: false }).success).toBe(false);
    expect(FareSummarySchema.safeParse({ price: null, ageDays: 0, deal: false, lastFailed: false }).success).toBe(false);
    expect(FareSummarySchema.safeParse({ price: 0, ageDays: 0, deal: false, lastFailed: false }).success).toBe(false);
  });

  it('summaries are keyed by trip id text', () => {
    const summary = { price: 450, ageDays: 0, deal: false, lastFailed: false };
    expect(FareSummariesSchema.safeParse({ '3': summary }).success).toBe(true);
    expect(FareSummariesSchema.safeParse({}).success).toBe(true);
    expect(FareSummariesSchema.safeParse({ abc: summary }).success).toBe(false);
    expect(FareSummariesSchema.safeParse({ '0': summary }).success).toBe(false);
  });

  it('the detail answer: no watch means nothing else; a watch needs a summary', () => {
    const watch = { tripId: 3, destinations: ['NRT'], nights: 7, targetPrice: null };
    const summary = { price: null, ageDays: null, deal: false, lastFailed: false };
    expect(FareWatchDetailResponseSchema.safeParse({ watch: null, current: null, checks: [], deals: [] }).success).toBe(true);
    expect(FareWatchDetailResponseSchema.safeParse({ watch, current: summary, checks: [CHECK], deals: [] }).success).toBe(true);
    expect(FareWatchDetailResponseSchema.safeParse({ watch: null, current: null, checks: [CHECK], deals: [] }).success).toBe(false);
    expect(FareWatchDetailResponseSchema.safeParse({ watch, current: null, checks: [], deals: [] }).success).toBe(false);
  });

  it('the detail answer holds at most the history limit', () => {
    const watch = { tripId: 3, destinations: ['NRT'], nights: 7, targetPrice: null };
    const summary = { price: 700, ageDays: 1, deal: false, lastFailed: false };
    const many = (n: number) => Array.from({ length: n }, () => CHECK);
    expect(FareWatchDetailResponseSchema.safeParse({ watch, current: summary, checks: many(60), deals: [] }).success).toBe(true);
    expect(FareWatchDetailResponseSchema.safeParse({ watch, current: summary, checks: many(61), deals: [] }).success).toBe(false);
  });

  it('the alert deal carries a label, a price, a kind and an age', () => {
    const alert = { id: 1, tripId: 3, placeLabel: 'Kyoto, Japan', kind: 'new_low', price: 700, daysSince: 0 };
    expect(FareAlertDealSchema.safeParse(alert).success).toBe(true);
    expect(FareAlertDealSchema.safeParse({ ...alert, placeLabel: '' }).success).toBe(false);
    expect(FareAlertDealSchema.safeParse({ ...alert, daysSince: -1 }).success).toBe(false);
  });
});

// ─── TV1c-C1 to C5: the watch hangs off a travel item (plan/tasks/TV1-travel-unify/SPEC-TV1c.md) ──

describe('TV1c-C1 planner, year and undated items', () => {
  it.each([['2099'], ['1900'], ['2100'], [null]])('planDate %j gives no search and no overlap, and does not throw', (planDate) => {
    expect(planFareSearches({ ...PLAN, planDate })).toEqual({ overlap: false, searches: [] });
  });

  it('a year or undated item is never an overlap, even when every home airport is a destination', () => {
    const same = { ...PLAN, homeAirports: ['ATL', 'JFK'], destinations: ['JFK', 'ATL'] };
    expect(planFareSearches({ ...same, planDate: '2099' })).toEqual({ overlap: false, searches: [] });
    expect(planFareSearches({ ...same, planDate: null })).toEqual({ overlap: false, searches: [] });
    expect(planFareSearches({ ...same, planDate: '2027-04-05' })).toEqual({ overlap: true, searches: [] });
  });

  it.each([['2099-13'], ['abc'], [''], ['2099-02-30'], ['1899'], ['2101'], ['20991'], ['209']])(
    'planDate %j still throws RangeError',
    (planDate) => {
      expect(() => planFareSearches({ ...PLAN, planDate })).toThrow(RangeError);
    },
  );

  it('a year or undated item still refuses malformed nights, members and airports', () => {
    expect(() => planFareSearches({ ...PLAN, planDate: null, nights: 0 })).toThrow(RangeError);
    expect(() => planFareSearches({ ...PLAN, planDate: '2099', members: 1.5 })).toThrow(RangeError);
    expect(() => planFareSearches({ ...PLAN, planDate: null, homeAirports: ['atl'] })).toThrow(RangeError);
    expect(() => planFareSearches({ ...PLAN, planDate: '2099', today: '2027-03' })).toThrow(RangeError);
  });

  it('a day item and a month item are unchanged by the new inputs', () => {
    expect(planFareSearches(PLAN).searches.map((s) => s.searchKey)).toEqual(['2027-04-05|2027-04-12|2|ATL,JFK|HND,NRT']);
    expect(planFareSearches({ ...PLAN, planDate: '2027-04' }).searches.map((s) => s.outboundDate)).toEqual([
      '2027-04-07',
      '2027-04-14',
      '2027-04-21',
    ]);
  });
});

describe('TV1c-C2 the key is a trip id', () => {
  const WATCH = { tripId: 7, destinations: ['HND'], nights: 7, targetPrice: null };
  const ALERT = { id: 1, tripId: 7, placeLabel: 'ZQTV Spring', kind: 'target', price: 450, daysSince: 0 };
  const SUMMARY = { price: 450, ageDays: 0, deal: false, lastFailed: false };

  it('FareWatchSchema parses a tripId and refuses a planId, alone or beside it', () => {
    expect(FareWatchSchema.safeParse(WATCH).success).toBe(true);
    const { tripId, ...rest } = WATCH;
    expect(tripId).toBe(7);
    expect(FareWatchSchema.safeParse({ ...rest, planId: 7 }).success).toBe(false);
    expect(FareWatchSchema.safeParse({ ...WATCH, planId: 7 }).success).toBe(false);
    expect(FareWatchSchema.safeParse(rest).success).toBe(false);
  });

  it.each([[0], [-1], [1.5], [2147483648], ['7']])('FareWatchSchema refuses tripId %j', (tripId) => {
    expect(FareWatchSchema.safeParse({ ...WATCH, tripId }).success).toBe(false);
  });

  it('FareAlertDealSchema parses a tripId and refuses a planId, alone or beside it', () => {
    expect(FareAlertDealSchema.safeParse(ALERT).success).toBe(true);
    const { tripId, ...rest } = ALERT;
    expect(tripId).toBe(7);
    expect(FareAlertDealSchema.safeParse({ ...rest, planId: 7 }).success).toBe(false);
    expect(FareAlertDealSchema.safeParse({ ...ALERT, planId: 7 }).success).toBe(false);
    expect(FareAlertDealSchema.safeParse(rest).success).toBe(false);
  });

  it('FareSummariesSchema accepts the key "7" and refuses "0", "07" and "x"', () => {
    expect(FareSummariesSchema.safeParse({ '7': SUMMARY }).success).toBe(true);
    expect(FareSummariesSchema.safeParse({ '0': SUMMARY }).success).toBe(false);
    expect(FareSummariesSchema.safeParse({ '07': SUMMARY }).success).toBe(false);
    expect(FareSummariesSchema.safeParse({ x: SUMMARY }).success).toBe(false);
  });

  it('the stored-watch answer carries the trip id', () => {
    expect(FareWatchResponseSchema.safeParse({ watch: WATCH }).success).toBe(true);
    expect(FareWatchResponseSchema.safeParse({ watch: { ...WATCH, tripId: undefined, planId: 7 } }).success).toBe(false);
  });
});

describe('TV1c-C3 the detail answer keeps its two cross-field rules', () => {
  const watch = { tripId: 7, destinations: ['HND', 'NRT'], nights: 7, targetPrice: 450 };
  const summary = { price: 700, ageDays: 1, deal: true, lastFailed: false };

  it('no watch means nothing else', () => {
    expect(FareWatchDetailResponseSchema.safeParse({ watch: null, current: null, checks: [], deals: [] }).success).toBe(true);
    expect(FareWatchDetailResponseSchema.safeParse({ watch: null, current: summary, checks: [], deals: [] }).success).toBe(false);
    expect(FareWatchDetailResponseSchema.safeParse({ watch: null, current: null, checks: [CHECK], deals: [] }).success).toBe(false);
    const deal = { id: 1, kind: 'target', searchKey: 'k', price: 450, openedOn: '2031-04-01' };
    expect(FareWatchDetailResponseSchema.safeParse({ watch: null, current: null, checks: [], deals: [deal] }).success).toBe(false);
  });

  it('a watch has a summary', () => {
    expect(FareWatchDetailResponseSchema.safeParse({ watch, current: summary, checks: [CHECK], deals: [] }).success).toBe(true);
    expect(FareWatchDetailResponseSchema.safeParse({ watch, current: null, checks: [], deals: [] }).success).toBe(false);
  });

  it('a watch with a plan key is refused', () => {
    const { tripId, ...rest } = watch;
    expect(tripId).toBe(7);
    expect(
      FareWatchDetailResponseSchema.safeParse({ watch: { ...rest, planId: 7 }, current: summary, checks: [], deals: [] }).success,
    ).toBe(false);
  });
});

describe('TV1c-C4 the watch request is unchanged', () => {
  it('defaults nights to 7 and targetPrice to null', () => {
    expect(FareWatchRequestSchema.parse({ destinations: ['NRT'] })).toEqual({ destinations: ['NRT'], nights: 7, targetPrice: null });
  });

  it('normalises lower case and surrounding spaces', () => {
    expect(FareWatchRequestSchema.parse({ destinations: ['hnd', ' nrt'] }).destinations).toEqual(['HND', 'NRT']);
  });

  it.each([[{ nights: 0 }], [{ nights: 61 }], [{ nights: 7.5 }], [{ nights: '7' }], [{ targetPrice: 0 }], [{ targetPrice: 450.5 }], [{ targetPrice: '450' }]])(
    'refuses %j',
    (patch) => {
      expect(FareWatchRequestSchema.safeParse({ destinations: ['NRT'], ...patch }).success).toBe(false);
    },
  );

  it('refuses seven destinations, a duplicate destination, an extra key and a trip id in the body', () => {
    expect(FareWatchRequestSchema.safeParse({ destinations: ['AAA', 'BBB', 'CCC', 'DDD', 'EEE', 'FFF', 'GGG'] }).success).toBe(false);
    expect(FareWatchRequestSchema.safeParse({ destinations: ['NRT', 'nrt'] }).success).toBe(false);
    expect(FareWatchRequestSchema.safeParse({ destinations: ['NRT'], x: 1 }).success).toBe(false);
    expect(FareWatchRequestSchema.safeParse({ destinations: ['NRT'], tripId: 7 }).success).toBe(false);
    expect(FareWatchRequestSchema.safeParse({ destinations: ['NRT'], planId: 7 }).success).toBe(false);
  });
});

describe('TV1c-C5 layering', () => {
  const source = readFileSync(fileURLToPath(new URL('./fares.ts', import.meta.url)), 'utf8');

  it('fares.ts imports exactly what it imported before TV1c', () => {
    const froms = Array.from(source.matchAll(/^import[^;]*?from '([^']+)';/gm)).map((m) => m[1]);
    expect(froms.sort()).toEqual(['./placePlans', 'zod']);
  });

  it.each([['new Date('], ['Date.now'], ['Date.UTC'], ['Intl.'], ['toLocale']])('fares.ts never contains %s', (word) => {
    expect(source.includes(word)).toBe(false);
  });

  it('fares.ts names no plan key, plan table or plan route', () => {
    for (const word of ['plan_id', 'planId', 'place_plans', 'plan_fare_watches', 'places/plans']) {
      expect(source.includes(word), word).toBe(false);
    }
  });
});
