// P8-42e1c — a held booking never silently revives a cancellation: the contract key and the page line,
// by schema checks, source scan and static render (U1, U2). No browser or jsdom here; the loaders that
// set the key are proven against Postgres in `app/api/v1/loyalty/loyaltyHoldGuard.test.ts` (I5).
//
// U1 is contract-only: both queue-item schemas take the new optional `codeCancelled` as a real boolean
// or not at all, stay strict, and the resolve answer gained no key (SPEC.md Deviations 2). U2 renders
// the real board with fabricated props: the fixed sentence of each section appears under a held item
// only when its `codeCancelled` is exactly `true`, never in the other section, and the three buttons
// stay. The source scan pins each sentence once in its own file and the carried once-counts.
//
// Every contract export and component is reached through a namespace import and asserted to be
// defined first, so a missing export fails as an assertion, not as a load error.
//
// EVERYTHING IS FABRICATED: `ZQ42E …` programs and people, masked codes, plain airport and carrier
// fixtures, and `YYYY-MM-DD` dates.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import * as loyalty from '@b8/contracts/loyalty';
import * as boardModule from '@/components/TravelBoard';

// The board's client components ask for a router; rendered to a string here, nothing navigates.
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {} }) }));

const WEB = fileURLToPath(new URL('../', import.meta.url));
const read = (f: string) => readFileSync(join(WEB, f), 'utf8');
const occurrences = (text: string, s: string) => text.split(s).length - 1;

const STAYS = 'components/LoyaltyStaysSection.tsx';
const FLIGHTS = 'components/LoyaltyFlightsSection.tsx';
const STAY_LINE = 'This stay was cancelled. Adding this booking will not bring it back.';
const FLIGHT_LINE = 'A flight in this booking was cancelled. Adding this booking will not bring it back.';
const BUTTONS = ['Add to this membership', 'Not mine', 'Ignore'];

/** The phrases T42e1-U14 and T42e1b-U13 pin exactly once per section; repeated so this file stands alone. */
const STAYS_PINNED = [
  'Hotel stays', 'Add a stay', 'Save stay', 'Upcoming', 'Completed this year', 'nights counted in', 'No stay counted yet',
  'Property not stated', 'Stays that need a membership', 'Add to this membership', 'Not mine', 'Ignore',
  'Cancelled stays are not counted.', 'Program-specific qualifying rules are not applied; every night of a completed stay counts.',
];
const FLIGHTS_PINNED = [
  'Add a flight', 'Save flight', 'Upcoming flights', 'Recent flights', 'No flights to show', 'Flights that need a membership',
  'Add to this membership', 'Not mine', 'Ignore',
  'Miles and status credits depend on the rules of each airline program and are not calculated here.',
  'Cancelled flights are not shown.',
];

type Schema = { safeParse(v: unknown): { success: boolean } };
/** The named export as a schema, after asserting that it is one. */
function schema(name: string): Schema {
  const s = (loyalty as Record<string, unknown>)[name] as Schema | undefined;
  expect(typeof s?.safeParse, `${name} is exported as a schema`).toBe('function');
  return s as Schema;
}
const accepts = (s: Schema, v: unknown, what: string) => expect(s.safeParse(v).success, `accepts ${what}`).toBe(true);
const refuses = (s: Schema, v: unknown, what: string) => expect(s.safeParse(v).success, `refuses ${what}`).toBe(false);

// ─── Fixtures ──────────────────────────────────────────────────────────────────────────────────

const LEG = { flightDate: '2026-03-10', origin: 'JFK', destination: 'LHR', carrier: 'ZQ', flightNumber: '412' };
/** The queue items of the 42e1 and 42e1b contract tests, which carry no `codeCancelled`. */
const STAY_ITEM = {
  id: 9, programId: 3, receivedOn: '2026-03-01', reason: 'unmatched_suffix', maskedSuffix: '••••7K9X', property: null,
  checkIn: '2026-03-10', checkOut: '2026-03-12', maskedCode: '••••AB12', state: 'booked', candidateMembershipIds: [],
};
const FLIGHT_ITEM = {
  id: 9, programId: 4, receivedOn: '2026-03-01', reason: 'unmatched_suffix', maskedSuffix: '••••7K9X', state: 'booked',
  maskedCode: '••••AB12', legs: [LEG], candidateMembershipIds: [],
};

const membership = (id: number, programId: number) => ({
  id, memberId: 5, memberDisplayName: 'ZQ42E Holder', programId, memberNumberMasked: null, tier: null, balance: null, unit: null,
  asOf: null, source: null, cardAccountId: null, cardAccountName: null, benefit: null, feeWatch: null, earn: null, earnEstimate: null, earnComparison: null,
});
/** A fabricated overview: one hotel and one airline program, a membership on each, nothing else. */
const OVERVIEW = {
  members: [{ id: 5, displayName: 'ZQ42E Holder', userId: null }],
  programs: [
    { id: 3, name: 'ZQ42E Harbour Rewards', kind: 'hotel', defaultUnit: 'points', aliases: [] },
    { id: 4, name: 'ZQ42E Wings Club', kind: 'airline', defaultUnit: 'miles', aliases: [] },
  ],
  cards: [
    { programId: 3, programName: 'ZQ42E Harbour Rewards', programKind: 'hotel', memberships: [membership(2, 3)] },
    { programId: 4, programName: 'ZQ42E Wings Club', programKind: 'airline', memberships: [membership(6, 4)] },
  ],
  instruments: [],
  cardAccounts: [],
  inbox: {
    configured: false, problem: 'unset', missing: [], retentionDays: 30, silenceDays: 45, lastCheck: null,
    senderDomains: [], coverage: [], forwarding: [], unknownSenders: [], unknownSenderTotal: 0, unattributed: 0,
  },
  inboxRead: { readable: false, lastRead: null, waiting: 0, failed: 0, needsAttentionTotal: 0, needsAttention: [], coverage: [], fromMail: [], screenshotDue: [] },
};

const bookingsWith = (item: Record<string, unknown>) => ({ year: 2026, nights: [{ membershipId: 2, nightsThisYear: null }], upcoming: [], completed: [], queue: [item] });
const flightsWith = (item: Record<string, unknown>) => ({ airlineMembershipIds: [6], upcoming: [], recent: [], queue: [item] });

/** The board, after asserting the module has a default export that is a component. */
function board(): (p: Record<string, unknown>) => ReturnType<typeof boardModule.default> {
  expect(typeof (boardModule as Record<string, unknown>).default, 'TravelBoard has a default export').toBe('function');
  return boardModule.default as unknown as (p: Record<string, unknown>) => ReturnType<typeof boardModule.default>;
}
const render = (props: Record<string, unknown>) => renderToStaticMarkup(createElement(board(), { tab: 'trips', ...props })).replace(/<!-- -->/g, '');

/** One section's markup: its heading up to the end of its section element. */
const sectionOf = (html: string, heading: string) => {
  const start = html.indexOf(`>${heading}<`);
  return start < 0 ? '' : html.slice(start, html.indexOf('</section>', start));
};

describe('a held booking never silently revives a cancellation (P8-42e1c)', () => {
  it('T42e1c-U1: both queue items take codeCancelled as an optional real boolean and stay strict; the resolve answer gained no key', () => {
    for (const [name, item] of [['LoyaltyBookingQueueItemSchema', STAY_ITEM], ['LoyaltyFlightQueueItemSchema', FLIGHT_ITEM]] as const) {
      const s = schema(name);
      accepts(s, item, `${name} without the key`);
      accepts(s, { ...item, codeCancelled: true }, `${name} with true`);
      accepts(s, { ...item, codeCancelled: false }, `${name} with false`);
      for (const bad of ['yes', 1, null]) refuses(s, { ...item, codeCancelled: bad }, `${name} with ${JSON.stringify(bad)}`);
      refuses(s, { ...item, codeCancelled: true, revived: false }, `${name} with an unknown extra key`);
    }
    // The payloads that carry them accept the key on their items too.
    accepts(schema('LoyaltyBookingsSchema'), bookingsWith({ ...STAY_ITEM, codeCancelled: true }), 'a bookings payload with the key');
    accepts(schema('LoyaltyFlightsSchema'), flightsWith({ ...FLIGHT_ITEM, codeCancelled: false }), 'a flights payload with the key');
    // No response key was added (SPEC.md Deviations 2).
    const resolved = schema('LoyaltyBookingResolveSchema');
    accepts(resolved, { id: 9, state: 'placed_by_hand' }, 'the unchanged answer');
    refuses(resolved, { id: 9, state: 'placed_by_hand', revived: false }, 'an answer with a revived key');
  });

  it('T42e1c-U2: each section shows its fixed sentence only for codeCancelled true, never in the other section, and keeps its buttons', () => {
    // Source scan: each sentence once in its own file and not in the other; the carried once-counts hold.
    const stays = read(STAYS);
    const flights = read(FLIGHTS);
    expect(stays, `${STAYS} exists`).not.toBe('');
    expect(flights, `${FLIGHTS} exists`).not.toBe('');
    expect(occurrences(stays, STAY_LINE)).toBe(1);
    expect(occurrences(stays, FLIGHT_LINE)).toBe(0);
    expect(occurrences(flights, FLIGHT_LINE)).toBe(1);
    expect(occurrences(flights, STAY_LINE)).toBe(0);
    for (const s of STAYS_PINNED) expect(occurrences(stays, s), `${STAYS}: ${s}`).toBe(1);
    for (const s of FLIGHTS_PINNED) expect(occurrences(flights, s), `${FLIGHTS}: ${s}`).toBe(1);
    for (const line of [STAY_LINE, FLIGHT_LINE]) for (const b of BUTTONS) expect(line).not.toContain(b);

    // Rendered: true shows the sentence once under the item, with the three buttons still there.
    const both = (stayOver: Record<string, unknown>, flightOver: Record<string, unknown>) => {
      const html = render({ overview: OVERVIEW, bookings: bookingsWith({ ...STAY_ITEM, ...stayOver }), flights: flightsWith({ ...FLIGHT_ITEM, ...flightOver }) });
      return { stays: sectionOf(html, 'Hotel stays'), flights: sectionOf(html, 'Flights') };
    };
    const on = both({ codeCancelled: true }, { codeCancelled: true });
    expect(on.stays).not.toBe('');
    expect(on.flights).not.toBe('');
    expect(occurrences(on.stays, STAY_LINE)).toBe(1);
    expect(occurrences(on.flights, FLIGHT_LINE)).toBe(1);
    expect(occurrences(on.stays, FLIGHT_LINE)).toBe(0);
    expect(occurrences(on.flights, STAY_LINE)).toBe(0);
    for (const b of BUTTONS) {
      expect(occurrences(on.stays, `>${b}<`), `stays: ${b}`).toBe(1);
      expect(occurrences(on.flights, `>${b}<`), `flights: ${b}`).toBe(1);
    }
    // The sentence sits under the item's summary and before its buttons.
    expect(on.stays.indexOf(STAY_LINE)).toBeGreaterThan(on.stays.indexOf('••••AB12'));
    expect(on.stays.indexOf(STAY_LINE)).toBeLessThan(on.stays.indexOf('>Add to this membership<'));
    expect(on.flights.indexOf(FLIGHT_LINE)).toBeLessThan(on.flights.indexOf('>Add to this membership<'));

    // One section flagged, the other not: only the flagged one shows its line.
    const onlyStay = both({ codeCancelled: true }, { codeCancelled: false });
    expect([occurrences(onlyStay.stays, STAY_LINE), occurrences(onlyStay.flights, FLIGHT_LINE)]).toEqual([1, 0]);
    const onlyFlight = both({ codeCancelled: false }, { codeCancelled: true });
    expect([occurrences(onlyFlight.stays, STAY_LINE), occurrences(onlyFlight.flights, FLIGHT_LINE)]).toEqual([0, 1]);

    // False, absent, and a cancellation item with false: no sentence, the buttons still rendered.
    const cases: [string, Record<string, unknown>, Record<string, unknown>][] = [
      ['false', { codeCancelled: false }, { codeCancelled: false }],
      ['absent', {}, {}],
      ['a cancellation item', { state: 'cancelled', codeCancelled: false }, { state: 'cancelled', legs: [], codeCancelled: false }],
    ];
    for (const [what, s, f] of cases) {
      const off = both(s, f);
      expect(off.stays, what).not.toBe('');
      expect(off.flights, what).not.toBe('');
      expect(occurrences(off.stays, STAY_LINE), `stays ${what}`).toBe(0);
      expect(occurrences(off.flights, FLIGHT_LINE), `flights ${what}`).toBe(0);
      expect(occurrences(off.stays + off.flights, 'will not bring it back'), what).toBe(0);
      for (const b of BUTTONS) expect(occurrences(off.stays, `>${b}<`), `stays ${what}: ${b}`).toBe(1);
    }
  });
});
