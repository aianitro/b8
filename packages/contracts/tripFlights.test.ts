// TR1at — the flights contract (plan/tasks/TR1at-trip-flights/SPEC.md DQ2, DQ6, DQ7, DQ14, DQ16; GATES.md A0; TRF-C1 to
// TRF-C14). Pure: the schemas and predicates of `tripFlights.ts` on fabricated input, the airport rule tied to the fare and
// loyalty rules on one table, the carrier and number shapes tied to the loyalty flight leg, the date window on fixed edges
// (leap years, month and year precision, the 1900 to 2100 clamp) and as a superset of the place-date rule, and the source
// itself scanned for a restated airport regex. Dates are literal 2087/2088 text; no clock is read.

import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FareAirportSchema } from './fares';
import { LoyaltyFlightLegSchema } from './loyalty';
import {
  TripDetailSchema, TripSummarySchema, tripDaysInMonth, tripPlaceDateProblem, type TripPrecision,
} from './trips';
import {
  TRIP_FLIGHT_CANDIDATES_CAP, TRIP_FLIGHT_CARRIER_MESSAGE, TRIP_FLIGHT_EMPTY_PATCH_MESSAGE, TRIP_FLIGHT_NUMBER_MESSAGE,
  TRIP_FLIGHT_REFUSALS, TRIP_FLIGHT_WINDOW_DAYS, TRIP_FLIGHTS_MAX, TripFlightCandidateSchema, TripFlightCreateRequestSchema,
  TripFlightPatchRequestSchema, TripFlightSchema, compareTripFlights, tripFlightDateProblem, tripFlightFieldsProblem,
  tripFlightWindow,
} from './tripFlights';

type Period = { precision: TripPrecision; start: string; end: string };
const day = (start: string, end = start): Period => ({ precision: 'day', start, end });
const month = (start: string, end = start): Period => ({ precision: 'month', start, end });
const year = (start: string, end = start): Period => ({ precision: 'year', start, end });

/** The messages of a failed parse, so a test can assert the fixed sentence and that no input is echoed. */
function messages(r: { success: boolean; error?: { issues: { message: string }[] } }): string[] {
  return r.success ? [] : (r.error?.issues ?? []).map((i) => i.message);
}

const create = (o: Record<string, unknown>) =>
  TripFlightCreateRequestSchema.safeParse({ date: '2087-06-10', origin: 'SFO', destination: 'CDG', ...o });
const leg = (o: Record<string, unknown>) =>
  LoyaltyFlightLegSchema.safeParse({ flightDate: '2087-06-10', origin: 'SFO', destination: 'CDG', carrier: 'UA', flightNumber: '412', ...o });

/** The next day of a 'YYYY-MM-DD' text, integer arithmetic only (the test walks periods day by day). */
function nextDay(d: string): string {
  let y = Number(d.slice(0, 4));
  let m = Number(d.slice(5, 7));
  let n = Number(d.slice(8, 10)) + 1;
  if (n > tripDaysInMonth(y, m)) { n = 1; m += 1; }
  if (m > 12) { m = 1; y += 1; }
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(n).padStart(2, '0')}`;
}

describe('field rules (TRF-C1 to TRF-C6)', () => {
  it('TRF-C1 the airport rule is the shared one: trimmed and upper-cased, three letters; one table agrees with fares and loyalty', () => {
    const ok = create({ origin: ' cdg ', destination: 'fco' });
    expect(ok.success).toBe(true);
    expect(ok.success && ok.data.origin).toBe('CDG');
    expect(ok.success && ok.data.destination).toBe('FCO');
    for (const bad of ['CD', 'CDGX', 'C1G', '', null, 123]) {
      const r = create({ origin: bad });
      expect(r.success, String(bad)).toBe(false);
      expect(messages(r)).toEqual([TRIP_FLIGHT_REFUSALS.airport]);
    }
    // One table of cases: each is accepted by all three rules or refused by all three, with the same stored form.
    const table: unknown[] = [' cdg ', 'CDG', 'fco', 'Ord', '  sFo', 'CD', 'CDGX', 'C1G', '', null, 123, 'C-G', 'ÉCD', 'cd g', '\tden\n'];
    expect(table.length).toBeGreaterThanOrEqual(12);
    for (const v of table) {
      const fare = FareAirportSchema.safeParse(v);
      const mine = create({ origin: v, destination: 'QQQ' });
      const loyal = leg({ origin: v, destination: 'QQQ' });
      expect(mine.success, `trip flight ${JSON.stringify(v)}`).toBe(fare.success);
      expect(loyal.success, `loyalty leg ${JSON.stringify(v)}`).toBe(fare.success);
      if (fare.success && mine.success && loyal.success) {
        expect(mine.data.origin).toBe(fare.data);
        expect(loyal.data.origin).toBe(fare.data);
      }
    }
  });

  it('TRF-C2 carrier and number: trimmed, whitespace removed, upper-cased, leading zeros kept; one table agrees with the loyalty leg', () => {
    const r = create({ carrier: 'ua', flightNumber: '412 a' });
    expect(r.success && [r.data.carrier, r.data.flightNumber]).toEqual(['UA', '412A']);
    const z = create({ carrier: ' b6 ', flightNumber: '0007' });
    expect(z.success && [z.data.carrier, z.data.flightNumber]).toEqual(['B6', '0007']);
    for (const bad of ['U', 'UAL', '', 'U-']) expect(messages(create({ carrier: bad, flightNumber: '12' }))).toContain(TRIP_FLIGHT_CARRIER_MESSAGE);
    for (const bad of ['12345', 'A12', '', '12AB']) expect(messages(create({ carrier: 'UA', flightNumber: bad }))).toContain(TRIP_FLIGHT_NUMBER_MESSAGE);
    const carriers: unknown[] = ['ua', 'UA', ' dl ', 'B6', '9W', 'U', 'UAL', '', 'U-', 7, null, 'u a'];
    for (const c of carriers) {
      const mine = create({ carrier: c, flightNumber: '12' });
      const loyal = leg({ carrier: c, flightNumber: '12' });
      // `null` is "no carrier" in a trip flight (then the pair rule refuses it); the loyalty leg always needs one.
      if (c === null) { expect(messages(mine)).toEqual([TRIP_FLIGHT_REFUSALS.carrierNumberPair]); expect(loyal.success).toBe(false); continue; }
      expect(mine.success, `carrier ${JSON.stringify(c)}`).toBe(loyal.success);
      if (mine.success && loyal.success) expect(mine.data.carrier).toBe(loyal.data.carrier);
    }
    const numbers: unknown[] = ['412 a', '412A', '0007', '7', ' 12 ', '1 2 3', '12345', 'A12', '', '12AB', 12, '9999Z'];
    for (const n of numbers) {
      const mine = create({ carrier: 'UA', flightNumber: n });
      const loyal = leg({ flightNumber: n });
      expect(mine.success, `number ${JSON.stringify(n)}`).toBe(loyal.success);
      if (mine.success && loyal.success) expect(mine.data.flightNumber).toBe(loyal.data.flightNumber);
    }
  });

  it('TRF-C3 carrier without number, and number without carrier, are refused; both null (or both absent) are accepted', () => {
    expect(messages(create({ carrier: 'UA' }))).toEqual([TRIP_FLIGHT_REFUSALS.carrierNumberPair]);
    expect(messages(create({ flightNumber: '12' }))).toEqual([TRIP_FLIGHT_REFUSALS.carrierNumberPair]);
    expect(messages(create({ carrier: 'UA', flightNumber: null }))).toEqual([TRIP_FLIGHT_REFUSALS.carrierNumberPair]);
    const bare = create({});
    expect(bare.success && [bare.data.carrier, bare.data.flightNumber]).toEqual([null, null]);
    const nulls = create({ carrier: null, flightNumber: null });
    expect(nulls.success && [nulls.data.carrier, nulls.data.flightNumber]).toEqual([null, null]);
    expect(tripFlightFieldsProblem({ origin: 'SFO', destination: 'CDG', carrier: 'UA', flightNumber: null })).toBe(TRIP_FLIGHT_REFUSALS.carrierNumberPair);
    expect(tripFlightFieldsProblem({ origin: 'SFO', destination: 'CDG', carrier: null, flightNumber: null })).toBeNull();
  });

  it('TRF-C4 the create request is strict: a member, a price, a code or a time is refused', () => {
    for (const key of ['memberId', 'price', 'confirmationCode', 'time']) {
      const r = create({ [key]: key === 'confirmationCode' ? 'ZQRM7K2' : 1 });
      expect(r.success, key).toBe(false);
      expect(messages(r).join(' ')).not.toContain('ZQRM7K2');
    }
  });

  it('TRF-C5 origin equal to destination after normalisation is refused with the fixed sentence', () => {
    expect(messages(create({ origin: 'cdg', destination: 'CDG' }))).toEqual([TRIP_FLIGHT_REFUSALS.airportsDiffer]);
    expect(messages(create({ origin: ' CDG', destination: 'cdg ' }))).toEqual([TRIP_FLIGHT_REFUSALS.airportsDiffer]);
  });

  it('TRF-C6 a date that is not a real day is refused with "Pick a day."', () => {
    for (const bad of ['2087-02-30', '2087-13-01', '87-06-01', '2087-06-01T00:00', '', null, 20870601, '2101-01-01', '1899-12-31']) {
      expect(messages(create({ date: bad })), String(bad)).toEqual([TRIP_FLIGHT_REFUSALS.day]);
    }
    expect(create({ date: '2088-02-29' }).success).toBe(true);
  });
});

describe('the date window (TRF-C7, TRF-C8)', () => {
  it('TRF-C7 the window is 3 days each way around the first and last day of the period, at every precision, leap years honoured', () => {
    expect(TRIP_FLIGHT_WINDOW_DAYS).toBe(3);
    const cases: [Period | null, string[], string[]][] = [
      [day('2087-06-10', '2087-06-12'), ['2087-06-07', '2087-06-15', '2087-06-11'], ['2087-06-06', '2087-06-16']],
      [month('2087-03'), ['2087-02-26', '2087-04-03'], ['2087-02-25', '2087-04-04']],
      [year('2088'), ['2087-12-29', '2089-01-03'], ['2087-12-28', '2089-01-04']],
      [month('2088-03'), ['2088-02-27'], ['2088-02-26']],
      [null, ['1900-01-01', '2100-12-31', '2087-06-10'], []],
    ];
    for (const [period, inside, outside] of cases) {
      for (const d of inside) expect(tripFlightDateProblem(period, d), `${JSON.stringify(period)} ${d}`).toBeNull();
      for (const d of outside) expect(tripFlightDateProblem(period, d), `${JSON.stringify(period)} ${d}`).toBe(TRIP_FLIGHT_REFUSALS.window);
    }
    expect(tripFlightWindow(day('2087-06-10', '2087-06-12'))).toEqual({ from: '2087-06-07', to: '2087-06-15' });
    expect(tripFlightWindow(month('2087-02'))).toEqual({ from: '2087-01-29', to: '2087-03-03' });
    expect(tripFlightWindow(month('2088-02'))).toEqual({ from: '2088-01-29', to: '2088-03-03' });
    // Clamped into 1900 to 2100.
    expect(tripFlightWindow(day('1900-01-01'))).toEqual({ from: '1900-01-01', to: '1900-01-04' });
    expect(tripFlightWindow(year('2100'))).toEqual({ from: '2099-12-29', to: '2100-12-31' });
    expect(tripFlightWindow(null)).toBeNull();
    expect(tripFlightDateProblem(day('2087-06-10'), '2087-02-30')).toBe(TRIP_FLIGHT_REFUSALS.day);
  });

  it('TRF-C8 the window is a superset of tripPlaceDateProblem on 20 fixed periods of every precision', () => {
    const periods: (Period | null)[] = [
      day('2087-06-10'), day('2087-06-10', '2087-06-12'), day('2087-12-30', '2088-01-02'), day('2088-02-28', '2088-03-01'),
      day('1900-01-01', '1900-01-05'), day('2100-12-25', '2100-12-31'), day('2087-02-27', '2087-03-02'),
      month('2087-03'), month('2088-02'), month('2087-02'), month('2087-11', '2088-01'), month('1900-01'), month('2100-12'),
      month('2087-12'), year('2088'), year('2087'), year('2087', '2088'), year('1900'), year('2100'), null,
    ];
    expect(periods).toHaveLength(20);
    let checked = 0;
    for (const period of periods) {
      // Walk from a month before to a month after the window, or the whole 1900 to 2100 edges for the undated case.
      const w = tripFlightWindow(period);
      const from = w === null ? '2087-05-01' : w.from < '1900-02-01' ? '1900-01-01' : `${w.from.slice(0, 7)}-01`;
      const to = w === null ? '2087-07-31' : w.to;
      for (let d = from; d <= to; d = nextDay(d)) {
        if (tripPlaceDateProblem(period, d, '2100-12-31') !== null) continue;
        expect(tripFlightDateProblem(period, d), `${JSON.stringify(period)} ${d}`).toBeNull();
        checked += 1;
      }
    }
    expect(checked).toBeGreaterThan(1000);
  });
});

describe('requests, responses and constants (TRF-C9 to TRF-C14)', () => {
  it('TRF-C9 the patch request is strict and needs at least one key; {} is refused with its fixed message', () => {
    expect(messages(TripFlightPatchRequestSchema.safeParse({}))).toEqual([TRIP_FLIGHT_EMPTY_PATCH_MESSAGE]);
    expect(TripFlightPatchRequestSchema.safeParse({ price: 1 }).success).toBe(false);
    expect(TripFlightPatchRequestSchema.safeParse({ carrier: 'ua' }).success).toBe(true);
    expect(TripFlightPatchRequestSchema.safeParse({ carrier: null }).success).toBe(true);
    const r = TripFlightPatchRequestSchema.safeParse({ origin: ' fco ' });
    expect(r.success && r.data).toEqual({ origin: 'FCO' });
  });

  it('TRF-C10 the flight payload is strict: a linked flight with a code, member, program, award, state or source is refused', () => {
    const linked = { id: 7, kind: 'linked', date: '2087-06-05', origin: 'CDG', destination: 'FCO', carrier: 'ZQ', flightNumber: '7' };
    expect(TripFlightSchema.safeParse(linked).success).toBe(true);
    for (const [key, value] of [['maskedCode', '••7K2'], ['membershipId', 1], ['programId', 1], ['award', true], ['state', 'booked'], ['source', 'email'], ['confirmationCode', 'ZQRM7K2']] as const) {
      expect(TripFlightSchema.safeParse({ ...linked, [key]: value }).success, key).toBe(false);
      expect(TripFlightCandidateSchema.safeParse({ ...linked, [key]: value }).success, `candidate ${key}`).toBe(false);
    }
    expect(TripFlightSchema.safeParse({ ...linked, carrier: null, flightNumber: null }).success).toBe(false);
    expect(TripFlightSchema.safeParse({ ...linked, kind: 'typed', carrier: null, flightNumber: null }).success).toBe(true);
    expect(TripFlightSchema.safeParse({ ...linked, origin: 'cdg' }).success).toBe(false);
  });

  it('TRF-C11 TripDetail and TripSummary keep today\'s keys: no flights key was added', () => {
    expect(Object.keys(TripDetailSchema.shape).sort()).toEqual([
      'actual', 'budget', 'budgetDifference', 'chargeCount', 'charges', 'cities', 'coverFocus', 'coverVersion', 'departureAirport', 'difference', 'end',
      'estimate', 'id', 'lines', 'memberIds', 'mode', 'name', 'needsConfirm', 'note', 'periodEnd', 'periodLabel', 'periodStart', 'places',
      'precision', 'spansTwoYears', 'start', 'tab', 'unplaced', 'went',
    ]);
    expect(Object.keys(TripSummarySchema.shape).sort()).toEqual([
      'actual', 'budget', 'budgetDifference', 'chargeCount', 'cities', 'coverFocus', 'coverVersion', 'departureAirport', 'difference', 'end', 'estimate',
      'id', 'lineCount', 'memberIds', 'mode', 'name', 'needsConfirm', 'note', 'periodEnd', 'periodLabel', 'periodStart', 'places', 'precision',
      'spansTwoYears', 'start', 'tab', 'went',
    ]);
  });

  it('TRF-C12 the caps: 40 flights per item, 25 candidates', () => {
    expect(TRIP_FLIGHTS_MAX).toBe(40);
    expect(TRIP_FLIGHT_CANDIDATES_CAP).toBe(25);
  });

  it('TRF-C13 the refusal sentences are exactly the ten of the spec; the three schema messages are fixed; none echoes input', () => {
    expect(Object.values(TRIP_FLIGHT_REFUSALS)).toEqual([
      'An airport is three letters.', 'The two airports must differ.', 'Pick a day.',
      'That date is more than 3 days outside the dates of this item.', 'Add the airline and the flight number together, or neither.',
      'That flight is already on this item.', 'An item holds at most 40 flights.', 'That flight is already on an item.',
      'Give this item dates to attach a flight.', 'That flight is not near the dates of this item.',
    ]);
    expect([TRIP_FLIGHT_CARRIER_MESSAGE, TRIP_FLIGHT_NUMBER_MESSAGE, TRIP_FLIGHT_EMPTY_PATCH_MESSAGE]).toEqual([
      'An airline is two letters or digits.', 'A flight number is one to four digits and an optional letter.', 'Nothing to change.',
    ]);
    const src = readFileSync(join(__dirname, 'tripFlights.ts'), 'utf8');
    const refusals = src.slice(src.indexOf('export const TRIP_FLIGHT_REFUSALS'), src.indexOf('} as const;', src.indexOf('export const TRIP_FLIGHT_REFUSALS')));
    expect(refusals).not.toMatch(/\$\{|`/);
    // Inputs that would be recognisable if echoed: none appears in any message.
    const inputs = ['ZQX1', 'ZQRM7K2', '2087-02-30', 'UALX', '99999'];
    const all = [
      ...messages(create({ origin: inputs[0] })), ...messages(create({ date: inputs[2] })), ...messages(create({ carrier: inputs[3], flightNumber: '1' })),
      ...messages(create({ carrier: 'UA', flightNumber: inputs[4] })), ...messages(create({ confirmationCode: inputs[1] })),
    ];
    for (const m of all) for (const v of inputs) expect(m).not.toContain(v);
  });

  it('TRF-C14 the contract imports the airport rule from fares.ts and restates no three-letter regex of its own', () => {
    const src = readFileSync(join(__dirname, 'tripFlights.ts'), 'utf8');
    expect(src).toMatch(/import \{[^}]*FareAirportSchema[^}]*\} from '\.\/fares';/);
    expect(src).not.toContain('A-Z]{3}');
  });

  it('TRF-C14b one order: date ascending, then id ascending', () => {
    const rows = [{ id: 5, date: '2087-06-02' }, { id: 2, date: '2087-06-03' }, { id: 3, date: '2087-06-02' }, { id: 1, date: '2087-06-03' }];
    expect([...rows].sort(compareTripFlights).map((r) => r.id)).toEqual([3, 5, 1, 2]);
  });
});
