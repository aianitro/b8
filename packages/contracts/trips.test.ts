// TR1a contract cases T1A-C1 to T1A-C5 (plan/tasks/TR1a-trips/SPEC.md, "Named test cases").
// Fixtures are fabricated. A comma-grouped estimate is built at runtime (SPEC.md A0.1) so no
// comma-grouped number is ever a literal in a tracked file.

import { describe, expect, it } from 'vitest';
import {
  TRAVEL_CATEGORY_NAME,
  TRIP_CANDIDATES_CAP,
  TRIP_LINE_KINDS,
  TRIP_MAX_LINES,
  TRIP_MAX_MEMBERS,
  TRIP_MAX_PLACES,
  TRIP_PERIOD_YEAR_MIN,
  TRIP_PICKER_OPTIONS_CAP,
  TRIP_SUGGESTIONS_CAP,
  TRIP_UNDATED_LABEL,
  TRIP_SUGGESTION_DAYS_AFTER,
  TRIP_SUGGESTION_MONTHS_BEFORE,
  TripCandidatesResponseSchema,
  TripChargeSchema,
  TripCoverFocusRequestSchema,
  TripCoverFocusResponseSchema,
  TripCoverFocusSchema,
  TripCoverResponseSchema,
  TripCreateRequestSchema,
  TripDetailSchema,
  TripDismissalResponseSchema,
  TripSuggestionsResponseSchema,
  TripIdSchema,
  TripLineCreateRequestSchema,
  TripLinePatchRequestSchema,
  TripLineSchema,
  TripLinkPutRequestSchema,
  TripPatchRequestSchema,
  TripRollupQuerySchema,
  TripRollupResponseSchema,
  TripSummarySchema,
  compareTripItemPlaces,
  tripDaysInMonth,
  tripPeriodProblem,
} from './trips';

const day = { name: 'ZQ1A Trip day', precision: 'day', start: '2027-04-12', end: '2027-04-18' };
const month = { name: 'ZQ1A Trip month', precision: 'month', start: '2027-04', end: '2027-06' };
const year = { name: 'ZQ1A Trip year', precision: 'year', start: '2027', end: '2027' };

const line = {
  id: 1,
  kind: 'hotel',
  label: 'ZQ1A hotel',
  estimate: '500.00',
  actual: '60.00',
  difference: '440.00',
  chargeCount: 2,
};
const charge = {
  transactionId: 7,
  lineId: 1,
  date: '2099-01-05',
  amount: '-40.00',
  merchant: 'ZQ1APLAIN',
  mappedCategory: 'Travel',
};
const core = {
  id: 3,
  name: 'ZQ1A Trip day',
  note: null,
  precision: 'day',
  start: '2099-04-12',
  end: '2099-04-18',
  periodStart: '2099-04-12',
  periodEnd: '2099-04-18',
  periodLabel: 'Apr 12 – Apr 18, 2099',
  spansTwoYears: false,
  tab: 'upcoming',
  estimate: '500.00',
  actual: '60.00',
  difference: '440.00',
  chargeCount: 2,
  budget: null,
  budgetDifference: null,
  // TV1a: the four keys every trip payload now carries (an item with no place and no member is valid).
  went: false,
  needsConfirm: false,
  places: [] as unknown[],
  // PL4: the sibling of places that every trip payload now carries.
  cities: [] as unknown[],
  memberIds: [] as unknown[],
  // TR1ag: required-nullable; null means no cover photo.
  coverVersion: null, coverFocus: null, mode: null, departureAirport: null,
};
const summary = { ...core, lineCount: 1 };
const detail = {
  ...core,
  lines: [line],
  unplaced: { actual: '0.00', chargeCount: 0 },
  charges: [charge],
};

describe('T1A-C1 trip create body and periods', () => {
  it('parses a valid body for each of the three precisions', () => {
    expect(TripCreateRequestSchema.safeParse(day).success).toBe(true);
    expect(TripCreateRequestSchema.safeParse(month).success).toBe(true);
    expect(TripCreateRequestSchema.safeParse(year).success).toBe(true);
  });

  it('allows start equal to end in every precision', () => {
    expect(TripCreateRequestSchema.safeParse({ ...day, end: day.start }).success).toBe(true);
    expect(TripCreateRequestSchema.safeParse({ ...month, end: month.start }).success).toBe(true);
  });

  it('refuses a precision and format mismatch', () => {
    const r = TripCreateRequestSchema.safeParse({ ...month, start: '2027-04-15' });
    expect(r.success).toBe(false);
    expect(TripCreateRequestSchema.safeParse({ ...day, start: '2027-04', end: '2027-04' }).success).toBe(false);
    expect(TripCreateRequestSchema.safeParse({ ...year, start: '2027-01', end: '2027-01' }).success).toBe(false);
  });

  it('refuses a mixed-precision start and end', () => {
    expect(TripCreateRequestSchema.safeParse({ ...day, end: '2027-04' }).success).toBe(false);
  });

  it('refuses non-calendar values', () => {
    expect(TripCreateRequestSchema.safeParse({ ...day, start: '2027-02-30', end: '2027-03-05' }).success).toBe(false);
    expect(TripCreateRequestSchema.safeParse({ ...month, start: '2027-13', end: '2027-13' }).success).toBe(false);
    expect(TripCreateRequestSchema.safeParse({ ...month, start: '2027-00', end: '2027-02' }).success).toBe(false);
    expect(TripCreateRequestSchema.safeParse({ ...day, start: '2100-02-29', end: '2100-03-01' }).success).toBe(false);
    expect(TripCreateRequestSchema.safeParse({ ...day, start: '2028-02-29', end: '2028-03-01' }).success).toBe(true);
  });

  it('refuses end before start', () => {
    expect(TripCreateRequestSchema.safeParse({ ...day, start: '2027-04-18', end: '2027-04-12' }).success).toBe(false);
    expect(TripCreateRequestSchema.safeParse({ ...month, start: '2027-06', end: '2027-04' }).success).toBe(false);
  });

  // TV1a A0d: the period year floor moved from 2000 to 1900 (a visit from the 1980s keeps its year); the roll-up stays 2000.
  it('refuses period years outside 1900 to 2100', () => {
    expect(TripCreateRequestSchema.safeParse({ ...year, start: '1899', end: '1899' }).success).toBe(false);
    expect(TripCreateRequestSchema.safeParse({ ...year, start: '2101', end: '2101' }).success).toBe(false);
    expect(TripCreateRequestSchema.safeParse({ ...year, start: '2000', end: '2100' }).success).toBe(true);
    expect(TripCreateRequestSchema.safeParse({ ...year, start: '1984', end: '1984' }).success).toBe(true);
    expect(TripCreateRequestSchema.safeParse({ ...year, start: '1900', end: '2100' }).success).toBe(true);
  });

  it('refuses an estimate and any other stray key (a budget is accepted since TR1c, see T1C-C1)', () => {
    expect(TripCreateRequestSchema.safeParse({ ...day, estimate: '100.00' }).success).toBe(false);
  });

  it('reports the issue on the field at fault', () => {
    const r = TripCreateRequestSchema.safeParse({ ...day, end: '2027-02-30' });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0].path).toEqual(['end']);
  });

  it('computes days in a month, leap years honoured', () => {
    expect(tripDaysInMonth(2028, 2)).toBe(29);
    expect(tripDaysInMonth(2027, 2)).toBe(28);
    expect(tripDaysInMonth(2100, 2)).toBe(28);
    expect(tripDaysInMonth(2000, 2)).toBe(29);
    expect(tripDaysInMonth(2027, 4)).toBe(30);
    expect(tripDaysInMonth(2027, 12)).toBe(31);
  });

  it('exposes the merged-period check a PATCH handler needs', () => {
    expect(tripPeriodProblem('month', '2027-04', '2027-03')).not.toBeNull();
    expect(tripPeriodProblem('month', '2027-04', '2027-04')).toBeNull();
  });

  it('patch: needs a field, restates the period with a precision, and refuses a stray key', () => {
    expect(TripPatchRequestSchema.safeParse({}).success).toBe(false);
    expect(TripPatchRequestSchema.safeParse({ name: 'ZQ1A renamed' }).success).toBe(true);
    expect(TripPatchRequestSchema.safeParse({ end: '2027-05-01' }).success).toBe(true);
    expect(TripPatchRequestSchema.safeParse({ precision: 'month' }).success).toBe(false);
    expect(TripPatchRequestSchema.safeParse({ precision: 'month', start: '2027-04-01', end: '2027-04-09' }).success).toBe(false);
    expect(TripPatchRequestSchema.safeParse({ precision: 'month', start: '2027-04', end: '2027-05' }).success).toBe(true);
  });

  it('path ids: a positive int4 with no sign, fraction or leading zero', () => {
    for (const ok of ['1', '42', '1073741824', '2147483647']) expect(TripIdSchema.safeParse(ok).success).toBe(true);
    for (const bad of ['abc', '0', '-1', '01', '1.5', '', '2147483648']) {
      expect(TripIdSchema.safeParse(bad).success).toBe(false);
    }
    expect(TripIdSchema.parse('1073741824')).toBe(1073741824);
  });

  it('roll-up year: four digits from 2000 to 2100', () => {
    expect(TripRollupQuerySchema.parse({ year: '2098' }).year).toBe(2098);
    for (const bad of ['1999', '2101', 'abc', '2027.5', '', '027']) {
      expect(TripRollupQuerySchema.safeParse({ year: bad }).success).toBe(false);
    }
    expect(TripRollupQuerySchema.safeParse({}).success).toBe(false);
  });
});

describe('T1A-C2 estimate text', () => {
  const accepted = ['0', '1200', '1200.5', '1200.50', '0.05', '9999999999'];
  it.each(accepted)('accepts %s', (estimate) => {
    expect(TripLineCreateRequestSchema.safeParse({ kind: 'other', label: 'ZQ1A line', estimate }).success).toBe(true);
  });

  const grouped = ['1', '200'].join(',');
  const refused: Array<[string, unknown]> = [
    ['empty', ''],
    ['negative', '-1'],
    ['exponent', '1e3'],
    ['comma-grouped (built at runtime)', grouped],
    ['three decimals', '1.005'],
    ['a JSON number', 1200],
    ['eleven whole digits', '12345678901'],
    ['leading plus', '+5'],
    ['no whole part', '.5'],
    ['trailing point', '5.'],
    ['spaces', ' 5'],
  ];
  it.each(refused)('refuses %s', (_label, estimate) => {
    expect(TripLineCreateRequestSchema.safeParse({ kind: 'other', label: 'ZQ1A line', estimate }).success).toBe(false);
  });

  it('the same rules hold on a line patch, and a patch needs a field', () => {
    expect(TripLinePatchRequestSchema.safeParse({ estimate: '12.5' }).success).toBe(true);
    expect(TripLinePatchRequestSchema.safeParse({ estimate: '-1' }).success).toBe(false);
    expect(TripLinePatchRequestSchema.safeParse({ estimate: grouped }).success).toBe(false);
    expect(TripLinePatchRequestSchema.safeParse({}).success).toBe(false);
  });
});

describe('T1A-C3 kinds and field limits', () => {
  it('accepts exactly the five kinds', () => {
    expect([...TRIP_LINE_KINDS]).toEqual(['flight', 'hotel', 'car_rental', 'tickets', 'other']);
    for (const kind of TRIP_LINE_KINDS) {
      expect(TripLineCreateRequestSchema.safeParse({ kind, label: 'ZQ1A', estimate: '1' }).success).toBe(true);
    }
    for (const kind of ['Flight', 'car rental', 'train', '', 'hotels', 5]) {
      expect(TripLineCreateRequestSchema.safeParse({ kind, label: 'ZQ1A', estimate: '1' }).success).toBe(false);
    }
  });

  it('name: 80 accepted, 81 refused, empty or blank refused, trimmed', () => {
    expect(TripCreateRequestSchema.safeParse({ ...day, name: 'x'.repeat(80) }).success).toBe(true);
    expect(TripCreateRequestSchema.safeParse({ ...day, name: 'x'.repeat(81) }).success).toBe(false);
    expect(TripCreateRequestSchema.safeParse({ ...day, name: '' }).success).toBe(false);
    expect(TripCreateRequestSchema.safeParse({ ...day, name: '   ' }).success).toBe(false);
    expect(TripCreateRequestSchema.parse({ ...day, name: '  ZQ1A padded  ' }).name).toBe('ZQ1A padded');
  });

  it('label: 80 accepted, 81 refused, empty refused', () => {
    const base = { kind: 'other', estimate: '1' };
    expect(TripLineCreateRequestSchema.safeParse({ ...base, label: 'x'.repeat(80) }).success).toBe(true);
    expect(TripLineCreateRequestSchema.safeParse({ ...base, label: 'x'.repeat(81) }).success).toBe(false);
    expect(TripLineCreateRequestSchema.safeParse({ ...base, label: '' }).success).toBe(false);
  });

  it('note: 500 accepted, 501 refused, empty accepted and stored as null, absent allowed', () => {
    expect(TripCreateRequestSchema.safeParse({ ...day, note: 'x'.repeat(500) }).success).toBe(true);
    expect(TripCreateRequestSchema.safeParse({ ...day, note: 'x'.repeat(501) }).success).toBe(false);
    expect(TripCreateRequestSchema.parse({ ...day, note: '' }).note).toBeNull();
    expect(TripCreateRequestSchema.parse({ ...day, note: '   ' }).note).toBeNull();
    expect(TripCreateRequestSchema.parse({ ...day, note: null }).note).toBeNull();
    expect(TripCreateRequestSchema.parse(day).note).toBeUndefined();
  });

  it('a link PUT needs both ids; lineId is a number or null, never absent or a string', () => {
    expect(TripLinkPutRequestSchema.safeParse({ tripId: 1, lineId: 2 }).success).toBe(true);
    expect(TripLinkPutRequestSchema.safeParse({ tripId: 1, lineId: null }).success).toBe(true);
    expect(TripLinkPutRequestSchema.safeParse({ tripId: 1 }).success).toBe(false);
    expect(TripLinkPutRequestSchema.safeParse({ tripId: '1', lineId: null }).success).toBe(false);
    expect(TripLinkPutRequestSchema.safeParse({ tripId: 0, lineId: null }).success).toBe(false);
    expect(TripLinkPutRequestSchema.safeParse({ tripId: 1, lineId: null, extra: 1 }).success).toBe(false);
  });
});

describe('T1A-C4 strict response schemas', () => {
  it('accepts well-formed line, charge, summary and detail payloads', () => {
    expect(TripLineSchema.safeParse(line).success).toBe(true);
    expect(TripChargeSchema.safeParse(charge).success).toBe(true);
    expect(TripSummarySchema.safeParse(summary).success).toBe(true);
    expect(TripDetailSchema.safeParse(detail).success).toBe(true);
  });

  it('refuses an extra key on a trip, a line and a charge', () => {
    expect(TripDetailSchema.safeParse({ ...detail, plaid_raw: {} }).success).toBe(false);
    expect(TripLineSchema.safeParse({ ...line, extra: 1 }).success).toBe(false);
    expect(TripChargeSchema.safeParse({ ...charge, accountNumber: '0000' }).success).toBe(false);
  });

  it('refuses a missing key', () => {
    const rest: Record<string, unknown> = { ...line };
    delete rest.chargeCount;
    expect(TripLineSchema.safeParse(rest).success).toBe(false);
  });

  it('every money field must be text with exactly two decimals', () => {
    for (const bad of ['60', '60.0', '60.000', 60, null, '1e2', '60,00', '-0.00', '01.00']) {
      expect(TripLineSchema.safeParse({ ...line, actual: bad }).success).toBe(false);
      expect(TripLineSchema.safeParse({ ...line, difference: bad }).success).toBe(false);
      expect(TripChargeSchema.safeParse({ ...charge, amount: bad }).success).toBe(false);
    }
    expect(TripLineSchema.safeParse({ ...line, actual: '-40.00', difference: '540.00' }).success).toBe(true);
    expect(TripLineSchema.safeParse({ ...line, actual: '0.00' }).success).toBe(true);
  });

  it('an estimate is never negative in a response', () => {
    expect(TripLineSchema.safeParse({ ...line, estimate: '-1.00' }).success).toBe(false);
    expect(TripSummarySchema.safeParse({ ...summary, estimate: '-1.00' }).success).toBe(false);
  });

  it('roll-up: budget and gap accept null and nothing else for absence, and are null together', () => {
    const ok = { year: 2098, planned: '750.50', tripCount: 3, budget: '2000.00', gap: '1249.50' };
    expect(TripRollupResponseSchema.safeParse(ok).success).toBe(true);
    expect(TripRollupResponseSchema.safeParse({ ...ok, budget: null, gap: null }).success).toBe(true);
    expect(TripRollupResponseSchema.safeParse({ ...ok, budget: '0.00', gap: '-750.50' }).success).toBe(true);
    for (const absent of ['', undefined, '0', 0, 'null']) {
      expect(TripRollupResponseSchema.safeParse({ ...ok, budget: absent, gap: null }).success).toBe(false);
      expect(TripRollupResponseSchema.safeParse({ ...ok, budget: null, gap: absent }).success).toBe(false);
    }
    expect(TripRollupResponseSchema.safeParse({ ...ok, budget: null }).success).toBe(false);
    expect(TripRollupResponseSchema.safeParse({ ...ok, gap: null }).success).toBe(false);
    expect(TripRollupResponseSchema.safeParse({ ...ok, planned: null }).success).toBe(false);
    expect(TripRollupResponseSchema.safeParse({ ...ok, year: 1999 }).success).toBe(false);
  });

  it('a detail holds at most 50 lines', () => {
    const lines = Array.from({ length: 51 }, (_, i) => ({ ...line, id: i + 1 }));
    expect(TripDetailSchema.safeParse({ ...detail, lines: lines.slice(0, 50) }).success).toBe(true);
    expect(TripDetailSchema.safeParse({ ...detail, lines }).success).toBe(false);
  });
});

describe('T1A-C5 exported caps and the Travel name', () => {
  it('caps are 50, 100 and 200', () => {
    expect(TRIP_MAX_LINES).toBe(50);
    expect(TRIP_CANDIDATES_CAP).toBe(100);
    expect(TRIP_PICKER_OPTIONS_CAP).toBe(200);
  });

  it('the Travel category name is the exact string Travel', () => {
    expect(TRAVEL_CATEGORY_NAME).toBe('Travel');
  });
});

// TR1b contract cases T1B-C1 to T1B-C4 (plan/tasks/TR1b-trips-suggest/SPEC.md, "Named test cases").
const sugg = {
  transactionId: 11,
  date: '2093-06-05',
  amount: '-40.00',
  merchant: 'ZQ1B Trip merchant',
  mappedCategory: 'Travel',
};
const suggestionsBody = {
  windowFrom: '2092-06-10',
  windowTo: '2093-06-19',
  total: 0,
  suggestions: [] as unknown[],
  dismissed: [] as unknown[],
};
const manySuggestions = (n: number) => Array.from({ length: n }, (_, i) => ({ ...sugg, transactionId: i + 1 }));

describe('T1B-C1 suggestions response', () => {
  it('parses empty lists with total 0, and 25 items with total 30', () => {
    expect(TripSuggestionsResponseSchema.safeParse(suggestionsBody).success).toBe(true);
    const full = { ...suggestionsBody, total: 30, suggestions: manySuggestions(25), dismissed: manySuggestions(25) };
    expect(TripSuggestionsResponseSchema.safeParse(full).success).toBe(true);
  });

  it('refuses an extra key at the top level and on an item', () => {
    expect(TripSuggestionsResponseSchema.safeParse({ ...suggestionsBody, suggestionCount: 1 }).success).toBe(false);
    expect(TripSuggestionsResponseSchema.safeParse({ ...suggestionsBody, plaidRaw: {} }).success).toBe(false);
    const item = { ...suggestionsBody, total: 1, suggestions: [{ ...sugg, plaidRaw: {} }] };
    expect(TripSuggestionsResponseSchema.safeParse(item).success).toBe(false);
    const dis = { ...suggestionsBody, dismissed: [{ ...sugg, suggestionCount: 1 }] };
    expect(TripSuggestionsResponseSchema.safeParse(dis).success).toBe(false);
  });

  it('refuses a window end that is not YYYY-MM-DD', () => {
    for (const bad of ['2092-06', '2092', '06/10/2092', '2092-6-10', '', null, 20920610]) {
      expect(TripSuggestionsResponseSchema.safeParse({ ...suggestionsBody, windowFrom: bad }).success).toBe(false);
      expect(TripSuggestionsResponseSchema.safeParse({ ...suggestionsBody, windowTo: bad }).success).toBe(false);
    }
  });

  it('refuses a negative, fractional, text or missing total', () => {
    for (const bad of [-1, 1.5, '3', null]) {
      expect(TripSuggestionsResponseSchema.safeParse({ ...suggestionsBody, total: bad }).success).toBe(false);
    }
    const rest: Record<string, unknown> = { ...suggestionsBody };
    delete rest.total;
    expect(TripSuggestionsResponseSchema.safeParse(rest).success).toBe(false);
  });

  it('refuses a list of 26, a null list and a missing list', () => {
    expect(TripSuggestionsResponseSchema.safeParse({ ...suggestionsBody, suggestions: manySuggestions(26) }).success).toBe(false);
    expect(TripSuggestionsResponseSchema.safeParse({ ...suggestionsBody, dismissed: manySuggestions(26) }).success).toBe(false);
    expect(TripSuggestionsResponseSchema.safeParse({ ...suggestionsBody, suggestions: null }).success).toBe(false);
    expect(TripSuggestionsResponseSchema.safeParse({ ...suggestionsBody, dismissed: null }).success).toBe(false);
    const rest: Record<string, unknown> = { ...suggestionsBody };
    delete rest.dismissed;
    expect(TripSuggestionsResponseSchema.safeParse(rest).success).toBe(false);
  });

  it('refuses an item amount that is not two-decimal text', () => {
    for (const bad of ['40', '40.0', '40.000', 40, null, '-0.00']) {
      const body = { ...suggestionsBody, total: 1, suggestions: [{ ...sugg, amount: bad }] };
      expect(TripSuggestionsResponseSchema.safeParse(body).success).toBe(false);
    }
  });
});

describe('T1B-C2 dismissal response', () => {
  const ok = { tripId: 3, transactionId: 11, dismissed: true };

  it('parses dismissed true and false', () => {
    expect(TripDismissalResponseSchema.safeParse(ok).success).toBe(true);
    expect(TripDismissalResponseSchema.safeParse({ ...ok, dismissed: false }).success).toBe(true);
  });

  it('refuses a missing field', () => {
    for (const key of ['tripId', 'transactionId', 'dismissed']) {
      const rest: Record<string, unknown> = { ...ok };
      delete rest[key];
      expect(TripDismissalResponseSchema.safeParse(rest).success).toBe(false);
    }
  });

  it('refuses a non-boolean dismissed, a zero or non-integer id and an extra key', () => {
    for (const bad of ['true', 1, 0, null]) {
      expect(TripDismissalResponseSchema.safeParse({ ...ok, dismissed: bad }).success).toBe(false);
    }
    for (const bad of [0, -1, 1.5, '3']) {
      expect(TripDismissalResponseSchema.safeParse({ ...ok, tripId: bad }).success).toBe(false);
      expect(TripDismissalResponseSchema.safeParse({ ...ok, transactionId: bad }).success).toBe(false);
    }
    expect(TripDismissalResponseSchema.safeParse({ ...ok, link: null }).success).toBe(false);
  });
});

describe('T1B-C3 suggestion constants', () => {
  it('are 25, 12 and 7, and the TR1a caps are unchanged', () => {
    expect(TRIP_SUGGESTIONS_CAP).toBe(25);
    expect(TRIP_SUGGESTION_MONTHS_BEFORE).toBe(12);
    expect(TRIP_SUGGESTION_DAYS_AFTER).toBe(7);
    expect(TRIP_CANDIDATES_CAP).toBe(100);
    expect(TRIP_PICKER_OPTIONS_CAP).toBe(200);
  });
});

describe('T1B-C4 TR1a shapes are unchanged', () => {
  it('a trip summary refuses a suggestionCount key and a detail refuses a suggestions key', () => {
    expect(TripSummarySchema.safeParse({ ...summary, suggestionCount: 2 }).success).toBe(false);
    expect(TripDetailSchema.safeParse({ ...detail, suggestions: [] }).success).toBe(false);
    expect(TripSummarySchema.safeParse(summary).success).toBe(true);
    expect(TripDetailSchema.safeParse(detail).success).toBe(true);
  });

  it('the candidates response still holds 100 and refuses 101', () => {
    const cand = (n: number) => Array.from({ length: n }, (_, i) => ({ ...sugg, transactionId: i + 1 }));
    expect(TripCandidatesResponseSchema.safeParse({ candidates: cand(100) }).success).toBe(true);
    expect(TripCandidatesResponseSchema.safeParse({ candidates: cand(101) }).success).toBe(false);
  });
});

// TR1c contract cases T1C-C1 to T1C-C4 (plan/tasks/TR1c-trip-budget/SPEC.md, "Named test cases").
// The comma-grouped text is built at runtime, never a literal (TR1a A0.1).
const groupedBudget = ['1', '200'].join(',');
const badBudgets: Array<[string, unknown]> = [
  ['empty', ''],
  ['leading space', ' 5'],
  ['trailing space', '5 '],
  ['leading plus', '+5'],
  ['negative', '-1'],
  ['negative zero', '-0'],
  ['exponent', '1e3'],
  ['comma-grouped (built at runtime)', groupedBudget],
  ['three decimals', '1.005'],
  ['eleven whole digits', '12345678901'],
  ['a JSON number', 5],
  ['a JSON boolean', false],
];

describe('T1C-C1 create budget', () => {
  it('parses absent, null and every accepted text', () => {
    expect(TripCreateRequestSchema.safeParse(day).success).toBe(true);
    for (const budget of [null, '0', '0.00', '1200', '1200.5', '1200.50', '9999999999.99']) {
      expect(TripCreateRequestSchema.safeParse({ ...day, budget }).success).toBe(true);
    }
  });

  it('keeps null as null and absent as absent (no budget is never zero)', () => {
    expect(TripCreateRequestSchema.parse({ ...day, budget: null }).budget).toBeNull();
    expect(TripCreateRequestSchema.parse(day).budget).toBeUndefined();
    expect(TripCreateRequestSchema.parse({ ...day, budget: '0' }).budget).toBe('0');
  });

  it.each(badBudgets)('refuses %s', (_label, budget) => {
    expect(TripCreateRequestSchema.safeParse({ ...day, budget }).success).toBe(false);
  });
});

describe('T1C-C2 patch budget', () => {
  it('a budget of null is a real change, and so is zero', () => {
    expect(TripPatchRequestSchema.safeParse({ budget: null }).success).toBe(true);
    expect(TripPatchRequestSchema.safeParse({ budget: '0' }).success).toBe(true);
    expect(TripPatchRequestSchema.safeParse({ budget: '5', name: 'x' }).success).toBe(true);
  });

  it('an empty patch, or one whose only key is undefined, still has nothing to change', () => {
    expect(TripPatchRequestSchema.safeParse({}).success).toBe(false);
    expect(TripPatchRequestSchema.safeParse({ budget: undefined }).success).toBe(false);
  });

  it.each(badBudgets)('refuses %s', (_label, budget) => {
    expect(TripPatchRequestSchema.safeParse({ budget }).success).toBe(false);
  });

  it('a precision change still needs both ends with a budget present', () => {
    expect(TripPatchRequestSchema.safeParse({ budget: '5', precision: 'month' }).success).toBe(false);
    expect(
      TripPatchRequestSchema.safeParse({ budget: '5', precision: 'month', start: '2027-04', end: '2027-05' }).success,
    ).toBe(true);
  });
});

describe('T1C-C3 response shape', () => {
  const withBudget = (budget: unknown, budgetDifference: unknown) => ({ ...core, budget, budgetDifference });
  const sum = (b: unknown, d: unknown) => ({ ...withBudget(b, d), lineCount: 1 });
  const det = (b: unknown, d: unknown) => ({ ...detail, ...withBudget(b, d) });

  it('parses null and null, a set budget, and a zero budget with a negative difference', () => {
    for (const [b, d] of [
      [null, null],
      ['300.00', '180.00'],
      ['0.00', '-10.00'],
    ]) {
      expect(TripSummarySchema.safeParse(sum(b, d)).success).toBe(true);
      expect(TripDetailSchema.safeParse(det(b, d)).success).toBe(true);
    }
  });

  it('refuses a missing budget key and a missing budgetDifference key', () => {
    for (const key of ['budget', 'budgetDifference']) {
      const s: Record<string, unknown> = { ...summary };
      delete s[key];
      const d: Record<string, unknown> = { ...detail };
      delete d[key];
      expect(TripSummarySchema.safeParse(s).success).toBe(false);
      expect(TripDetailSchema.safeParse(d).success).toBe(false);
    }
  });

  it('refuses a negative, one-decimal, whole or numeric budget', () => {
    for (const bad of ['-1.00', '5', '5.0', 5, '-0.00']) {
      expect(TripSummarySchema.safeParse(sum(bad, '1.00')).success).toBe(false);
      expect(TripDetailSchema.safeParse(det(bad, '1.00')).success).toBe(false);
    }
  });

  it('refuses a budgetDifference that is not two-decimal text or is negative zero', () => {
    for (const bad of ['5', 5, '-0.00']) {
      expect(TripSummarySchema.safeParse(sum('10.00', bad)).success).toBe(false);
    }
  });

  it('budget and budgetDifference are null together', () => {
    expect(TripSummarySchema.safeParse(sum(null, '1.00')).success).toBe(false);
    expect(TripSummarySchema.safeParse(sum('1.00', null)).success).toBe(false);
    expect(TripDetailSchema.safeParse(det(null, '1.00')).success).toBe(false);
    expect(TripDetailSchema.safeParse(det('1.00', null)).success).toBe(false);
  });

  it('still refuses an extra key', () => {
    expect(TripSummarySchema.safeParse({ ...sum('10.00', '5.00'), budgetLeft: '5.00' }).success).toBe(false);
    expect(TripDetailSchema.safeParse({ ...det('10.00', '5.00'), budgetLeft: '5.00' }).success).toBe(false);
  });
});

// TV1a contract cases TV1-C2 and TV1-C3 (plan/tasks/TV1-travel-unify/SPEC.md "Named test cases", amendments A0a and A0d).
// The map and the Past rule are in travel.test.ts. Every fixture is fabricated; no clock is read.
const jp = { kind: 'country', code: 'JP' };
const undatedCore = {
  ...core,
  precision: null,
  start: null,
  end: null,
  periodStart: null,
  periodEnd: null,
  spansTwoYears: null,
  periodLabel: TRIP_UNDATED_LABEL,
  tab: 'past',
};
const undatedSummary = { ...undatedCore, lineCount: 0 };

describe('TV1-C2 trip schemas', () => {
  it('create: no period at all parses (undated), also with explicit nulls', () => {
    expect(TripCreateRequestSchema.safeParse({ name: 'ZQTV Old' }).success).toBe(true);
    expect(TripCreateRequestSchema.safeParse({ name: 'ZQTV Old', precision: null, start: null, end: null }).success).toBe(true);
    expect(TripCreateRequestSchema.parse({ name: 'ZQTV Old' }).precision).toBeUndefined();
  });

  it('create: precision without start or end, start or end without precision, and any two of three are refused', () => {
    const cases: Array<Record<string, unknown>> = [
      { precision: 'day' },
      { precision: 'day', start: '2027-04-12' },
      { precision: 'day', end: '2027-04-12' },
      { start: '2027-04-12', end: '2027-04-18' },
      { start: '2027-04-12' },
      { end: '2027-04-18' },
      { precision: 'day', start: null, end: '2027-04-18' },
    ];
    for (const c of cases) {
      expect(TripCreateRequestSchema.safeParse({ name: 'ZQTV x', ...c }).success).toBe(false);
    }
  });

  it('create: the first missing period field carries the issue', () => {
    const r = TripCreateRequestSchema.safeParse({ name: 'ZQTV x', precision: 'day', start: '2027-04-12' });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0].path).toEqual(['end']);
  });

  it('every pre-existing period refusal still holds and a 1984 year is accepted, 1899 refused', () => {
    expect(TripCreateRequestSchema.safeParse({ ...day, start: '2027-02-30', end: '2027-03-05' }).success).toBe(false);
    expect(TripCreateRequestSchema.safeParse({ ...day, start: '2027-04-18', end: '2027-04-12' }).success).toBe(false);
    expect(TripCreateRequestSchema.safeParse({ ...month, start: '2027-13', end: '2027-13' }).success).toBe(false);
    expect(TripCreateRequestSchema.safeParse({ ...day, start: '2027-04', end: '2027-04' }).success).toBe(false);
    expect(TripCreateRequestSchema.safeParse({ name: 'ZQTV y', precision: 'year', start: '1984', end: '1984' }).success).toBe(true);
    expect(TripCreateRequestSchema.safeParse({ name: 'ZQTV y', precision: 'year', start: '1899', end: '1899' }).success).toBe(false);
    expect(TRIP_PERIOD_YEAR_MIN).toBe(1900);
    expect(tripPeriodProblem('year', '1984', '1984')).toBeNull();
    expect(tripPeriodProblem('year', '1899', '1899')).not.toBeNull();
    expect(tripPeriodProblem('day', '1984-05-01', '1984-05-02')).toBeNull();
  });

  it('the roll-up year floor is still 2000', () => {
    for (const bad of ['1999', '1984', '1900']) {
      expect(TripRollupQuerySchema.safeParse({ year: bad }).success).toBe(false);
    }
    expect(TripRollupQuerySchema.safeParse({ year: '2000' }).success).toBe(true);
    const ok = { year: 2098, planned: '1.00', tripCount: 1, budget: null, gap: null };
    expect(TripRollupResponseSchema.safeParse({ ...ok, year: 1999 }).success).toBe(false);
  });

  it('patch: explicit nulls make an item undated; any half-null is refused', () => {
    expect(TripPatchRequestSchema.safeParse({ precision: null, start: null, end: null }).success).toBe(true);
    for (const bad of [
      { precision: null },
      { precision: null, start: null },
      { precision: null, end: null },
      { precision: null, start: '2027-04', end: null },
      { start: null },
      { end: null },
      { start: null, end: null },
      { precision: 'month', start: null, end: '2027-05' },
      { precision: 'month', start: '2027-04', end: null },
    ]) {
      expect(TripPatchRequestSchema.safeParse(bad).success).toBe(false);
    }
    expect(TripPatchRequestSchema.safeParse({ start: '2027-04-01' }).success).toBe(true);
  });

  it('patch: went is a boolean; needsConfirm accepts false only', () => {
    expect(TripPatchRequestSchema.safeParse({ went: true }).success).toBe(true);
    expect(TripPatchRequestSchema.safeParse({ went: false }).success).toBe(true);
    expect(TripPatchRequestSchema.safeParse({ needsConfirm: false }).success).toBe(true);
    expect(TripPatchRequestSchema.safeParse({ needsConfirm: true }).success).toBe(false);
    expect(TripPatchRequestSchema.safeParse({ went: 'yes' }).success).toBe(false);
    expect(TripCreateRequestSchema.safeParse({ ...day, went: true }).success).toBe(true);
    expect(TripCreateRequestSchema.safeParse({ ...day, needsConfirm: false }).success).toBe(false);
    expect(TripCreateRequestSchema.safeParse({ ...day, needsConfirm: true }).success).toBe(false);
  });

  it('places: catalog places and a typed name inside a country or state parse; names are normalised', () => {
    const body = {
      ...day,
      places: [jp, { kind: 'country', code: 'JP', name: '  Kyoto ' }, { kind: 'state', code: 'DE' }, { kind: 'park', code: 'yell' }],
    };
    const r = TripCreateRequestSchema.safeParse(body);
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.places?.[1]).toEqual({ kind: 'country', code: 'JP', name: 'Kyoto' });
  });

  it.each([
    ['a duplicate catalog place', [jp, jp]],
    ['a duplicate typed place differing only in case', [{ ...jp, name: 'Kyoto' }, { ...jp, name: 'kyoto' }]],
    ['a typed name on a park', [{ kind: 'park', code: 'yell', name: 'Old Faithful' }]],
    ['a name over 60 characters', [{ ...jp, name: 'x'.repeat(61) }]],
    ['an empty name', [{ ...jp, name: '' }]],
    ['a null name', [{ ...jp, name: null }]],
    ['a lower-case country code', [{ kind: 'country', code: 'jp' }]],
    ['an upper-case park code', [{ kind: 'park', code: 'YELL' }]],
    ['a code outside the catalog', [{ kind: 'country', code: 'ZZ' }]],
    ['a state code in the country list', [{ kind: 'country', code: 'TX' }]],
    ['an unknown kind', [{ kind: 'city', code: 'JP' }]],
    ['an extra key', [{ ...jp, region: 'x' }]],
  ])('places: refuses %s', (_label, places) => {
    expect(TripCreateRequestSchema.safeParse({ ...day, places }).success).toBe(false);
    expect(TripPatchRequestSchema.safeParse({ places }).success).toBe(false);
  });

  it('places: a name of exactly 60 characters is accepted, the cap is stated, and an empty list is a real value', () => {
    expect(TripCreateRequestSchema.safeParse({ ...day, places: [{ ...jp, name: 'x'.repeat(60) }] }).success).toBe(true);
    expect(TripPatchRequestSchema.safeParse({ places: [] }).success).toBe(true);
    expect(TRIP_MAX_PLACES).toBe(50);
    const countries = ['AF', 'AL', 'DZ', 'AD', 'AO', 'AG', 'AR', 'AM', 'AU', 'AT', 'AZ', 'BS', 'BH', 'BD', 'BB', 'BY', 'BE', 'BZ', 'BJ', 'BT', 'BO', 'BA', 'BW', 'BR', 'BN', 'BG', 'BF', 'BI', 'KH', 'CM', 'CA', 'CV', 'CF', 'TD', 'CL', 'CN', 'CO', 'KM', 'CG', 'CD', 'CR', 'CI', 'HR', 'CU', 'CY', 'CZ', 'DK', 'DJ', 'DM', 'DO'];
    const fifty = countries.map((code) => ({ kind: 'country', code }));
    expect(fifty).toHaveLength(50);
    expect(TripCreateRequestSchema.safeParse({ ...day, places: fifty }).success).toBe(true);
    expect(TripCreateRequestSchema.safeParse({ ...day, places: [...fifty, jp] }).success).toBe(false);
  });

  it('memberIds: distinct positive int4 ids, any order, empty allowed, at most 50', () => {
    expect(TripCreateRequestSchema.safeParse({ ...day, memberIds: [3, 1, 2] }).success).toBe(true);
    expect(TripCreateRequestSchema.safeParse({ ...day, memberIds: [] }).success).toBe(true);
    expect(TripPatchRequestSchema.safeParse({ memberIds: [] }).success).toBe(true);
    for (const bad of [[1, 1], [0], [-1], [1.5], ['1'], [2147483648], [null]]) {
      expect(TripCreateRequestSchema.safeParse({ ...day, memberIds: bad }).success).toBe(false);
      expect(TripPatchRequestSchema.safeParse({ memberIds: bad }).success).toBe(false);
    }
    const ids = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
    expect(TRIP_MAX_MEMBERS).toBe(50);
    expect(TripCreateRequestSchema.safeParse({ ...day, memberIds: ids(50) }).success).toBe(true);
    expect(TripCreateRequestSchema.safeParse({ ...day, memberIds: ids(51) }).success).toBe(false);
  });

  it('a patch whose only key is places, memberIds or went has something to change', () => {
    for (const body of [{ places: [] }, { memberIds: [] }, { went: false }]) {
      expect(TripPatchRequestSchema.safeParse(body).success).toBe(true);
    }
    expect(TripPatchRequestSchema.safeParse({ places: undefined }).success).toBe(false);
  });

  it('a response of a dated item parses with the new keys; every new key is required', () => {
    expect(TripSummarySchema.safeParse(summary).success).toBe(true);
    for (const key of ['went', 'needsConfirm', 'places', 'cities', 'memberIds']) {
      const s: Record<string, unknown> = { ...summary };
      delete s[key];
      expect(TripSummarySchema.safeParse(s).success).toBe(false);
      const d: Record<string, unknown> = { ...detail };
      delete d[key];
      expect(TripDetailSchema.safeParse(d).success).toBe(false);
    }
  });

  it('TripSummary of an undated item parses with null period fields and the label Date unknown', () => {
    expect(TRIP_UNDATED_LABEL).toBe('Date unknown');
    expect(TripSummarySchema.safeParse(undatedSummary).success).toBe(true);
    expect(TripDetailSchema.safeParse({ ...detail, ...undatedCore }).success).toBe(true);
  });

  it('the six period fields are null together; one set field or one null field is refused', () => {
    for (const key of ['precision', 'start', 'end', 'periodStart', 'periodEnd', 'spansTwoYears']) {
      const oneSet = { ...undatedSummary, [key]: key === 'spansTwoYears' ? false : key === 'precision' ? 'day' : '2027-04-12' };
      expect(TripSummarySchema.safeParse(oneSet).success).toBe(false);
      const oneNull = { ...summary, [key]: null };
      expect(TripSummarySchema.safeParse(oneNull).success).toBe(false);
    }
    expect(TripSummarySchema.safeParse({ ...undatedSummary, periodStart: '2027-04-12' }).success).toBe(false);
    expect(TripSummarySchema.safeParse({ ...undatedSummary, periodEnd: '2027-04-12' }).success).toBe(false);
  });

  it('periodLabel is Date unknown exactly when undated, and is never null', () => {
    expect(TripSummarySchema.safeParse({ ...undatedSummary, periodLabel: 'Apr 2099' }).success).toBe(false);
    expect(TripSummarySchema.safeParse({ ...summary, periodLabel: TRIP_UNDATED_LABEL }).success).toBe(false);
    expect(TripSummarySchema.safeParse({ ...undatedSummary, periodLabel: null }).success).toBe(false);
    expect(TripSummarySchema.safeParse({ ...summary, periodLabel: '' }).success).toBe(false);
  });

  it('flags and tab agree: undated or went is past, needsConfirm is upcoming and dated, never both flags', () => {
    expect(TripSummarySchema.safeParse({ ...undatedSummary, tab: 'upcoming' }).success).toBe(false);
    expect(TripSummarySchema.safeParse({ ...summary, went: true, tab: 'upcoming' }).success).toBe(false);
    expect(TripSummarySchema.safeParse({ ...summary, went: true, tab: 'past' }).success).toBe(true);
    expect(TripSummarySchema.safeParse({ ...summary, needsConfirm: true, tab: 'upcoming' }).success).toBe(true);
    expect(TripSummarySchema.safeParse({ ...summary, needsConfirm: true, tab: 'past' }).success).toBe(false);
    expect(TripSummarySchema.safeParse({ ...summary, needsConfirm: true, went: true, tab: 'upcoming' }).success).toBe(false);
    expect(TripSummarySchema.safeParse({ ...undatedSummary, needsConfirm: true, tab: 'upcoming' }).success).toBe(false);
  });

  it('response places: catalog-valid, in the fixed order, distinct; member ids ascending and distinct', () => {
    const ok = { ...summary, places: [{ kind: 'country', code: 'MX' }, { kind: 'state', code: 'CA' }], memberIds: [1, 3] };
    expect(TripSummarySchema.safeParse(ok).success).toBe(true);
    expect(TripSummarySchema.safeParse({ ...ok, places: [...ok.places].reverse() }).success).toBe(false);
    expect(TripSummarySchema.safeParse({ ...ok, places: [ok.places[0], ok.places[0]] }).success).toBe(false);
    expect(TripSummarySchema.safeParse({ ...ok, places: [{ kind: 'country', code: 'ZZ' }] }).success).toBe(false);
    expect(TripSummarySchema.safeParse({ ...ok, places: [{ kind: 'country', code: 'JP', name: 'kyoto  x' }] }).success).toBe(false);
    expect(TripSummarySchema.safeParse({ ...ok, places: [{ kind: 'country', code: 'JP', name: null }] }).success).toBe(false);
    expect(TripSummarySchema.safeParse({ ...ok, memberIds: [3, 1] }).success).toBe(false);
    expect(TripSummarySchema.safeParse({ ...ok, memberIds: [1, 1] }).success).toBe(false);
    expect(TripSummarySchema.safeParse({ ...ok, memberIds: [0] }).success).toBe(false);
  });

  it('places sort country, state, park, then code in byte order, then no name before a name', () => {
    const order = [
      { kind: 'country', code: 'DE' },
      { kind: 'country', code: 'JP' },
      { kind: 'country', code: 'JP', name: 'Kyoto' },
      { kind: 'state', code: 'CA' },
      { kind: 'state', code: 'DC' },
      { kind: 'park', code: 'yell' },
    ] as const;
    for (let i = 0; i < order.length; i += 1) {
      for (let j = 0; j < order.length; j += 1) {
        const got = Math.sign(compareTripItemPlaces(order[i], order[j]));
        expect(got).toBe(Math.sign(i - j));
      }
    }
    expect(compareTripItemPlaces({ kind: 'state', code: 'DC' }, { kind: 'state', code: 'De' })).toBeLessThan(0);
  });
});

describe('TV1-C3 suggestion response window', () => {
  const dated = { windowFrom: '2092-06-10', windowTo: '2093-06-19', total: 0, suggestions: [], dismissed: [] };

  it('parses the dated case unchanged and the undated case with both ends null', () => {
    expect(TripSuggestionsResponseSchema.safeParse(dated).success).toBe(true);
    expect(TripSuggestionsResponseSchema.safeParse({ ...dated, windowFrom: null, windowTo: null }).success).toBe(true);
  });

  it('refuses exactly one null end', () => {
    expect(TripSuggestionsResponseSchema.safeParse({ ...dated, windowFrom: null }).success).toBe(false);
    expect(TripSuggestionsResponseSchema.safeParse({ ...dated, windowTo: null }).success).toBe(false);
  });

  it('an undated window carries total 0 and empty lists; anything else is refused', () => {
    const undated = { ...dated, windowFrom: null, windowTo: null };
    expect(TripSuggestionsResponseSchema.safeParse({ ...undated, total: 1 }).success).toBe(false);
    expect(TripSuggestionsResponseSchema.safeParse({ ...undated, suggestions: manySuggestions(1) }).success).toBe(false);
    expect(TripSuggestionsResponseSchema.safeParse({ ...undated, dismissed: manySuggestions(1) }).success).toBe(false);
  });
});

describe('T1C-C4 nothing else moved', () => {
  it('the roll-up response has exactly its five keys and refuses an extra', () => {
    const ok = { year: 2098, planned: '750.50', tripCount: 3, budget: '2000.00', gap: '1249.50' };
    expect(TripRollupResponseSchema.safeParse(ok).success).toBe(true);
    expect(Object.keys(ok)).toEqual(['year', 'planned', 'tripCount', 'budget', 'gap']);
    expect(TripRollupResponseSchema.safeParse({ ...ok, budgetedTrips: 1 }).success).toBe(false);
  });

  it('create and patch still refuse an estimate key and an unknown key', () => {
    expect(TripCreateRequestSchema.safeParse({ ...day, estimate: '100.00' }).success).toBe(false);
    expect(TripCreateRequestSchema.safeParse({ ...day, unknown: 1 }).success).toBe(false);
    expect(TripPatchRequestSchema.safeParse({ estimate: '100.00' }).success).toBe(false);
  });

  it('the suggestions response and a candidate still refuse a budget key', () => {
    expect(TripSuggestionsResponseSchema.safeParse({ ...suggestionsBody, budget: '1.00' }).success).toBe(false);
    expect(TripCandidatesResponseSchema.safeParse({ candidates: [{ ...sugg, budget: '1.00' }] }).success).toBe(false);
  });
});

// TR1aj (plan/tasks/TR1aj-cover-reposition/SPEC.md, negative controls #17 to #19): the cover's focal point. The point and the
// photo travel together; a stored axis is 0 to 100 with at most two decimals; the PATCH body may carry more decimals (the
// route rounds once, GATES.md G1 deviation) but nothing outside 0 to 100 and nothing that is not a number.
describe('T1AJ-C1 photo and point travel together (#17)', () => {
  const withCover = (coverVersion: number | null, coverFocus: unknown) => ({ coverVersion, coverFocus });
  it('refuses a photo with no point and a point with no photo, on the summary and the detail', () => {
    for (const [schema, base] of [[TripSummarySchema, summary], [TripDetailSchema, detail]] as const) {
      const noPoint = schema.safeParse({ ...base, ...withCover(3, null) });
      expect(noPoint.success).toBe(false);
      expect(noPoint.error?.issues.some((i) => i.path.join('.') === 'coverFocus')).toBe(true);
      expect(schema.safeParse({ ...base, ...withCover(null, { x: 50, y: 50 }) }).success).toBe(false);
    }
  });
  it('parses both null and both set, a 0 axis included', () => {
    for (const [schema, base] of [[TripSummarySchema, summary], [TripDetailSchema, detail]] as const) {
      expect(schema.safeParse({ ...base, ...withCover(null, null) }).success).toBe(true);
      expect(schema.safeParse({ ...base, ...withCover(3, { x: 50, y: 50 }) }).success).toBe(true);
      expect(schema.parse({ ...base, ...withCover(3, { x: 0, y: 0 }) }).coverFocus).toEqual({ x: 0, y: 0 });
    }
  });
  it('the key is required: a payload without it is refused', () => {
    const rest: Record<string, unknown> = { ...summary };
    delete rest.coverFocus;
    expect(TripSummarySchema.safeParse(rest).success).toBe(false);
  });
});

describe('T1AJ-C2 the axis rule (#18)', () => {
  const bad: unknown[] = [
    { x: -1, y: 50 }, { x: 100.5, y: 50 }, { x: 50.123, y: 50 }, { x: Number.NaN, y: 50 }, { x: 50, y: '50' },
    { x: 50 }, { x: 50, y: 50, z: 1 }, { x: Number.POSITIVE_INFINITY, y: 50 },
  ];
  it('refuses out of range, three decimals, NaN, a string, a missing y and an extra key', () => {
    for (const v of bad) {
      expect(TripCoverFocusSchema.safeParse(v).success, String(JSON.stringify(v))).toBe(false);
      expect(TripSummarySchema.safeParse({ ...summary, coverVersion: 3, coverFocus: v }).success).toBe(false);
    }
  });
  it('parses the edges and two decimals', () => {
    expect(TripCoverFocusSchema.parse({ x: 0, y: 100 })).toEqual({ x: 0, y: 100 });
    expect(TripCoverFocusSchema.parse({ x: 33.33, y: 50 })).toEqual({ x: 33.33, y: 50 });
    expect(TripSummarySchema.safeParse({ ...summary, coverVersion: 3, coverFocus: { x: 33.33, y: 50 } }).success).toBe(true);
  });
});

describe('T1AJ-C3 request and response schemas (#19)', () => {
  it('the request refuses the out-of-range and non-number bodies of the route controls #7 and #9', () => {
    const refused: unknown[] = [
      { x: -0.01, y: 50 }, { x: 100.01, y: 50 }, { x: 50, y: -1 }, { x: 50, y: 101 },
      { x: '50', y: 50 }, { x: null, y: 50 }, { x: true, y: 50 }, { x: 50 }, { y: 50 }, {}, [], '50', null, undefined,
      { x: 50, y: 50, z: 1 },
    ];
    for (const v of refused) expect(TripCoverFocusRequestSchema.safeParse(v).success, String(JSON.stringify(v))).toBe(false);
  });
  it('the request accepts the edges and more than two decimals (the route rounds once)', () => {
    for (const v of [{ x: 0, y: 0 }, { x: 100, y: 100 }, { x: 33.333, y: 66.666 }, { x: 0.004, y: 99.996 }]) {
      expect(TripCoverFocusRequestSchema.parse(v)).toEqual(v);
    }
  });
  it('the response is never null and never empty, and carries the stored two decimals', () => {
    expect(TripCoverFocusResponseSchema.safeParse({ coverFocus: null }).success).toBe(false);
    expect(TripCoverFocusResponseSchema.safeParse({}).success).toBe(false);
    expect(TripCoverFocusResponseSchema.safeParse({ coverFocus: { x: 33.333, y: 50 } }).success).toBe(false);
    expect(TripCoverFocusResponseSchema.parse({ coverFocus: { x: 20, y: 80 } })).toEqual({ coverFocus: { x: 20, y: 80 } });
  });
  it('the TR1ag upload response stays strict: it refuses a coverFocus key', () => {
    expect(TripCoverResponseSchema.safeParse({ coverVersion: 3 }).success).toBe(true);
    expect(TripCoverResponseSchema.safeParse({ coverVersion: 3, coverFocus: { x: 50, y: 50 } }).success).toBe(false);
  });
});
