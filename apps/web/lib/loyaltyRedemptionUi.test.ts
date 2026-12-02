// P8-42e2 — the redemption and elite contracts (U1) and the two new /travel sections by static render
// and source scan (U2). No browser or jsdom here; what the page renders over real HTTP is the surface
// script's H19.
//
// U1 reads every contract export through a namespace import and asserts it is defined first, so an
// absent export is an assertion failure here, not a load error. U2 renders the real board with
// fabricated props, and the proposal view of the cash-rate screenshot on its own (it holds a read the
// board only has after a tap). The component files are read only if they exist.
//
// EVERYTHING IS FABRICATED: ZQ42E names and codes, plain airport fixtures, and prices that are a
// repeated digit built from parts. A rendered price is built as a dollar sign plus the string, never
// written with a dollar sign directly before a digit.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import * as loyalty from '@b8/contracts/loyalty';
import type { LoyaltyBookings, LoyaltyOverview } from '@b8/contracts/loyalty';
import TravelBoard from '@/components/TravelBoard';
import * as redemptionsSection from '@/components/LoyaltyRedemptionsSection';

// The board's client components ask for a router; rendered to a string here, nothing navigates.
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {} }) }));

const WEB = fileURLToPath(new URL('../', import.meta.url));
const read = (f: string) => (existsSync(join(WEB, f)) ? readFileSync(join(WEB, f), 'utf8') : '');
const occurrences = (text: string, s: string) => text.split(s).length - 1;
const REDEMPTIONS_FILE = 'components/LoyaltyRedemptionsSection.tsx';
const ELITE_FILE = 'components/LoyaltyEliteSection.tsx';

/** A heading as text of its own: JSX text or a string literal holding exactly it (as the flights test counts). */
const standalone = (text: string, heading: string) => (text.match(new RegExp(`[>'"\`]${heading}[<'"\`]`, 'g')) ?? []).length;

type Parser = { safeParse(v: unknown): { success: boolean } };
/** A named contract export, after asserting it exists. */
function schema(name: string): Parser {
  const s = (loyalty as Record<string, unknown>)[name] as { safeParse?: unknown } | undefined;
  expect(typeof s?.safeParse, `${name} is exported`).toBe('function');
  return s as Parser;
}
const accepts = (name: string, v: unknown, what = JSON.stringify(v)) => expect(schema(name).safeParse(v).success, `${name} accepts ${what}`).toBe(true);
const refuses = (name: string, v: unknown, what = JSON.stringify(v)) => expect(schema(name).safeParse(v).success, `${name} refuses ${what}`).toBe(false);

const CODE_CANARY = 'ZQ42ECODECANARY4';
const PRICE = ['44', '40'].join('.');
const OTHER_PRICE = ['55', '50'].join('.');

const stayEntry = (over: Record<string, unknown> = {}) => ({
  kind: 'stay', id: 21, membershipId: 2, programId: 3, maskedCode: '••••RD21', cashPrice: null, cashPriceSource: null,
  instrumentId: null, eligibleInstrumentIds: [], property: 'ZQ42E Harbour Inn', checkIn: '2026-05-10', checkOut: '2026-05-12', ...over,
});
const flightEntry = (over: Record<string, unknown> = {}) => ({
  kind: 'flight', id: 22, membershipId: 6, programId: 4, maskedCode: '••••RD22', cashPrice: null, cashPriceSource: null,
  instrumentId: null, eligibleInstrumentIds: [], flightDate: '2026-04-02', origin: 'JFK', destination: 'LHR', ...over,
});

// ─── The fabricated page ───────────────────────────────────────────────────────────────────────

const membership = (id: number, programId: number, name: string) => ({
  id, memberId: 5, memberDisplayName: name, programId, memberNumberMasked: null, tier: null, balance: null, unit: null,
  asOf: null, source: null, cardAccountId: null, cardAccountName: null, benefit: null, feeWatch: null, earn: null, earnEstimate: null, earnComparison: null,
});
const instrument = (id: number, membershipId: number, kind: string, description: string) => ({
  id, membershipId, kind, description, issuedOn: null, expiresOn: null, usedOn: null, source: 'typed',
});
const OVERVIEW = {
  members: [{ id: 5, displayName: 'ZQ42E Holder', userId: null }],
  programs: [
    { id: 3, name: 'ZQ42E Harbour Rewards', kind: 'hotel', defaultUnit: 'points', aliases: [] },
    { id: 4, name: 'ZQ42E Wings Club', kind: 'airline', defaultUnit: 'miles', aliases: [] },
  ],
  cards: [
    { programId: 3, programName: 'ZQ42E Harbour Rewards', programKind: 'hotel', memberships: [membership(2, 3, 'ZQ42E Holder'), membership(7, 3, 'ZQ42E Second'), membership(8, 3, 'ZQ42E Third')] },
    { programId: 4, programName: 'ZQ42E Wings Club', programKind: 'airline', memberships: [membership(6, 4, 'ZQ42E Holder')] },
  ],
  instruments: [
    instrument(11, 2, 'free_night', 'ZQ42E Free Night A'),
    instrument(12, 2, 'travel_credit', 'ZQ42E Travel Credit B'),
    instrument(13, 2, 'other', 'ZQ42E Other C'),
    instrument(14, 6, 'companion_fare', 'ZQ42E Companion D'),
  ],
  cardAccounts: [],
  inbox: {
    configured: false, problem: 'unset', missing: [], retentionDays: 30, silenceDays: 45, lastCheck: null,
    senderDomains: [], coverage: [], forwarding: [], unknownSenders: [], unknownSenderTotal: 0, unattributed: 0,
  },
  inboxRead: { readable: false, lastRead: null, waiting: 0, failed: 0, needsAttentionTotal: 0, needsAttention: [], coverage: [], fromMail: [], screenshotDue: [] },
} as unknown as LoyaltyOverview;

const BOOKINGS: LoyaltyBookings = {
  year: 2026,
  nights: [{ membershipId: 2, nightsThisYear: 12 }, { membershipId: 7, nightsThisYear: null }, { membershipId: 8, nightsThisYear: null }],
  upcoming: [],
  completed: [{
    id: 1, membershipId: 2, programId: 3, property: null, maskedCode: '••••ARY1',
    checkIn: '2026-03-10', checkOut: '2026-03-12', nights: 2, state: 'booked', source: 'typed', award: true,
  }],
  queue: [],
};
const FLIGHTS = {
  airlineMembershipIds: [6],
  upcoming: [{ id: 1, membershipId: 6, programId: 4, maskedCode: '••••UPC1', flightDate: '2026-04-02', origin: 'JFK', destination: 'LHR', carrier: 'ZQ', flightNumber: '11', state: 'booked', source: 'email', award: true }],
  recent: [],
  queue: [],
} as unknown as loyalty.LoyaltyFlights;
const ELITE = { progress: [{ membershipId: 2, targetNights: 40, nightsThisYear: 12 }, { membershipId: 7, targetNights: 30, nightsThisYear: null }] };

type Props = { overview: LoyaltyOverview; bookings?: LoyaltyBookings; flights?: loyalty.LoyaltyFlights; redemptions?: unknown; elite?: unknown };
const render = (props: Props) =>
  renderToStaticMarkup(createElement(TravelBoard as unknown as (p: Props) => ReturnType<typeof TravelBoard>, props)).replace(/<!-- -->/g, '');

/** A section's markup: its heading up to the end of its section element. */
const sectionOf = (html: string, heading: string) => {
  const start = html.indexOf(`>${heading}</h2>`);
  return start < 0 ? '' : html.slice(start, html.indexOf('</section>', start));
};
/** The entries of a section, by list item. */
const itemsOf = (html: string) => html.split('<li').slice(1);
/** The visible text of some markup, tags removed. */
const textOf = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

describe('redemptions and elite progress (P8-42e2)', () => {
  it('T42e2-U1: the contract refuses every non-canonical price, a price without its source, a client-named source, an over-full payload and an out-of-range target', () => {
    expect((loyalty as Record<string, unknown>).LOYALTY_REDEMPTIONS_MAX, 'LOYALTY_REDEMPTIONS_MAX is exported').toBe(100);
    const R = 'LoyaltyRedemptionSchema';
    // A canonical price with each source, and no price with no source.
    for (const source of ['typed', 'email', 'screenshot']) {
      accepts(R, stayEntry({ cashPrice: PRICE, cashPriceSource: source }), `a price from ${source}`);
      accepts(R, flightEntry({ cashPrice: PRICE, cashPriceSource: source }), `a flight price from ${source}`);
    }
    accepts(R, stayEntry());
    accepts(R, stayEntry({ property: null, instrumentId: 11, eligibleInstrumentIds: [12, 13] }));
    refuses(R, stayEntry({ cashPrice: PRICE }), 'a price with no source');
    refuses(R, stayEntry({ cashPriceSource: 'typed' }), 'a source with no price');
    refuses(R, stayEntry({ cashPrice: 44.4, cashPriceSource: 'typed' }), 'a JSON number');
    const nonCanonical: [string, string][] = [
      ['zero', '0.00'], ['a negative', `-${PRICE}`], ['one decimal place', PRICE.slice(0, -1)], ['no decimal part', '44'],
      ['three decimal places', `${PRICE}4`], ['exponent notation', '4.4e1'], ['empty', ''], ['a leading space', ` ${PRICE}`],
      ['a leading zero', `0${PRICE}`], ['a separator', ['4', '444'].join(',') + '.40'], ['seven integer digits', `${'4'.repeat(7)}.40`],
    ];
    for (const [what, price] of nonCanonical) refuses(R, stayEntry({ cashPrice: price, cashPriceSource: 'typed' }), what);
    refuses(R, stayEntry({ total: PRICE }), 'an unknown extra key');
    refuses(R, stayEntry({ confirmationCode: CODE_CANARY }), 'a full-code key');
    refuses(R, stayEntry({ memberNumber: 'ZQ42ENUMBER7K9X' }), 'a member-number key');
    refuses(R, stayEntry({ maskedCode: CODE_CANARY }), 'a full code in the masked field');
    refuses(R, stayEntry({ eligibleInstrumentIds: [13, 12] }), 'an unordered eligible list');

    // The payload: hasMore only with a full list, never more than the cap.
    const P = 'LoyaltyRedemptionsSchema';
    const full = Array.from({ length: 100 }, (_, k) => stayEntry({ id: 300 - k, maskedCode: '••••FULL' }));
    accepts(P, { redemptions: full, hasMore: true }, 'a full list with hasMore');
    accepts(P, { redemptions: full, hasMore: false }, 'a full list without hasMore');
    accepts(P, { redemptions: [], hasMore: false }, 'an empty list');
    refuses(P, { redemptions: [stayEntry()], hasMore: true }, 'hasMore with one entry');
    refuses(P, { redemptions: [...full, stayEntry({ id: 1 })], hasMore: true }, 'more than the cap');
    refuses(P, { redemptions: [stayEntry({ id: 1 }), stayEntry({ id: 2 })], hasMore: false }, 'ids ascending on one date');

    // The patch request: never a source, a state or a booking key; at least one key.
    const Q = 'LoyaltyRedemptionPatchRequestSchema';
    for (const bad of [{ source: 'typed' }, { cashPrice: PRICE, source: 'typed' }, { cashPrice: PRICE, cashPriceSource: 'typed' }, {}, { cashPrice: PRICE, state: 'booked' },
      { membershipId: 2 }, { instrumentId: 0 }, { instrumentId: -1 }, { instrumentId: '11' }, { cashPrice: 44 }, { cashPrice: `${PRICE}4` }]) refuses(Q, bad);
    for (const good of [{ cashPrice: null }, { instrumentId: null }, { cashPrice: null, instrumentId: null }, { cashPrice: PRICE }, { instrumentId: 11 }]) accepts(Q, good);

    // The screenshot confirm: canonical, never null, nothing else.
    const C = 'LoyaltyRedemptionScreenshotConfirmRequestSchema';
    accepts(C, { cashPrice: PRICE });
    for (const bad of [{ cashPrice: null }, { cashPrice: PRICE.slice(0, -1) }, { cashPrice: PRICE, source: 'screenshot' }, {}]) refuses(C, bad);

    // The cash-rate read answer.
    const A = 'LoyaltyCashRateReadSchema';
    accepts(A, { outcome: 'disabled', errorCode: null, cashPrice: null });
    accepts(A, { outcome: 'error', errorCode: 'rate_limited', cashPrice: null });
    accepts(A, { outcome: 'read', errorCode: null, cashPrice: PRICE });
    accepts(A, { outcome: 'read', errorCode: null, cashPrice: null });
    for (const bad of [{ outcome: 'read', errorCode: null, cashPrice: PRICE, currency: 'USD' }, { outcome: 'disabled', errorCode: null, cashPrice: PRICE },
      { outcome: 'error', errorCode: null, cashPrice: null }, { outcome: 'read', errorCode: null, cashPrice: '44.4' }]) refuses(A, bad);

    // The elite target request and the progress entry.
    const T = 'LoyaltyEliteTargetRequestSchema';
    for (const good of [{ nights: 1 }, { nights: 40 }, { nights: 365 }, { nights: null }]) accepts(T, good);
    for (const bad of [{ nights: 0 }, { nights: 366 }, { nights: 1.5 }, { nights: '40' }, { nights: 40, year: 2026 }, {}]) refuses(T, bad);
    const E = 'LoyaltyEliteProgressSchema';
    accepts(E, { membershipId: 2, targetNights: 40, nightsThisYear: null });
    accepts(E, { membershipId: 2, targetNights: 40, nightsThisYear: 12 });
    refuses(E, { membershipId: 2, targetNights: 40, nightsThisYear: -1 });
    refuses(E, { membershipId: 2, targetNights: 40, nightsThisYear: 0 });
    refuses(E, { membershipId: 2, targetNights: 40, nightsThisYear: 12, percent: 30 });
    accepts('LoyaltyEliteSchema', { progress: [{ membershipId: 2, targetNights: 40, nightsThisYear: 12 }] });

    // The three new envelopes: the error branch passes, a success with no data does not, no member number.
    for (const name of ['LoyaltyRedemptionResponseSchema', 'LoyaltyCashRateReadResponseSchema', 'LoyaltyEliteTargetResponseSchema']) {
      accepts(name, { success: false, error: { code: 'INVALID_INPUT', message: 'The request is not valid.' } });
      refuses(name, { success: true });
      expect(JSON.stringify(schema(name)), name).not.toContain('memberNumber"');
    }
    accepts('LoyaltyRedemptionResponseSchema', { success: true, data: stayEntry() });
    accepts('LoyaltyEliteTargetResponseSchema', { success: true, data: { membershipId: 2, nights: null } });

    // Nothing else moved: the twelve error codes, and the older payloads still refuse the new keys.
    expect(loyalty.LoyaltyErrorCodeSchema.options).toHaveLength(12);
    const overview = JSON.parse(JSON.stringify(OVERVIEW));
    for (const key of ['redemptions', 'elite', 'targetNights']) {
      refuses('LoyaltyBookingsSchema', { ...BOOKINGS, [key]: [] }, `bookings with ${key}`);
      refuses('LoyaltyFlightsSchema', { airlineMembershipIds: [], upcoming: [], recent: [], queue: [], [key]: [] }, `flights with ${key}`);
      refuses('LoyaltyOverviewSchema', { ...overview, [key]: [] }, `the overview with ${key}`);
      refuses('LoyaltyMembershipSchema', { ...membership(2, 3, 'ZQ42E Holder'), [key]: 1 }, `a membership with ${key}`);
    }
  });

  it('T42e2-U2: each section once, only with something to show; prices printed verbatim or a dash; one tap per eligible instrument; masked codes; the proposal and the elite lines', () => {
    expect(typeof redemptionsSection.default, 'the redemptions section is exported').toBe('function');
    const proposal = (redemptionsSection as Record<string, unknown>).CashRateProposal as ((p: Record<string, unknown>) => ReturnType<typeof TravelBoard>) | undefined;
    expect(typeof proposal, 'CashRateProposal is exported').toBe('function');

    const redemptions = {
      redemptions: [
        // The full code rides along on the fixture, under a key no component reads, to prove it never renders.
        stayEntry({ id: 23, checkIn: '2026-06-01', checkOut: '2026-06-03', eligibleInstrumentIds: [11, 12], confirmationCode: CODE_CANARY }),
        flightEntry({ id: 22, cashPrice: PRICE, cashPriceSource: 'email', instrumentId: 14 }),
        stayEntry({ id: 21, property: null, checkIn: '2026-03-10', checkOut: '2026-03-12', cashPrice: OTHER_PRICE, cashPriceSource: 'typed' }),
      ],
      hasMore: false,
    };
    const html = render({ overview: OVERVIEW, bookings: BOOKINGS, flights: FLIGHTS as never, redemptions, elite: ELITE });
    expect(standalone(html, 'Redemptions')).toBe(1);
    expect(standalone(html, 'Elite progress')).toBe(1);
    expect(html).not.toContain(CODE_CANARY);
    expect(html).not.toContain('Showing the newest redemptions only.');
    // Neither new section sits inside the stays or flights sections, and both come after flights.
    for (const inner of [sectionOf(html, 'Hotel stays'), sectionOf(html, 'Flights')]) {
      expect(inner).not.toBe('');
      expect(inner).not.toMatch(/>Redemptions<|>Elite progress</);
    }
    expect(html.indexOf('>Flights</h2>')).toBeLessThan(html.indexOf('>Redemptions</h2>'));
    expect(html.indexOf('>Redemptions</h2>')).toBeLessThan(html.indexOf('>Elite progress</h2>'));

    const [unpriced, linked, typedPrice] = itemsOf(sectionOf(html, 'Redemptions'));
    // No price: a dash, never a zero, and one control per eligible instrument only.
    expect(textOf(unpriced)).toContain('—');
    expect(textOf(unpriced)).not.toMatch(/(^|[^0-9.])0(\.00)?([^0-9]|$)/);
    expect(textOf(unpriced)).toContain('ZQ42E Harbour Inn · 2026-06-01 to 2026-06-03 · ••••RD21');
    expect(occurrences(unpriced, 'data-instrument=')).toBe(2);
    expect(unpriced).toContain('Paid with ZQ42E Free Night A');
    expect(unpriced).toContain('Paid with ZQ42E Travel Credit B');
    expect(unpriced).not.toContain('ZQ42E Companion D');
    expect(unpriced).not.toContain('Remove certificate');
    // A linked flight: its instrument and the control to remove it, no per-instrument controls.
    expect(textOf(linked)).toContain('2026-04-02 · JFK to LHR · ••••RD22');
    expect(linked).toContain('Paid with ZQ42E Companion D');
    expect(linked).toContain('Remove certificate');
    expect(occurrences(linked, 'data-instrument=')).toBe(0);
    expect(textOf(linked)).toContain('$' + PRICE);
    expect(textOf(linked)).toContain('printed on the confirmation');
    expect(textOf(typedPrice)).toContain('$' + OTHER_PRICE);
    expect(textOf(typedPrice)).toContain('typed');
    expect(textOf(typedPrice)).toContain('Property not stated');
    const shot = render({ overview: OVERVIEW, redemptions: { redemptions: [stayEntry({ cashPrice: PRICE, cashPriceSource: 'screenshot' })], hasMore: false } });
    expect(textOf(sectionOf(shot, 'Redemptions'))).toContain(`${'$' + PRICE} · from a screenshot`);
    expect(occurrences(sectionOf(html, 'Redemptions'), 'Read the cash rate from a screenshot')).toBe(redemptions.redemptions.length);

    // The cap's sentence: exactly once with hasMore, never without.
    const full = Array.from({ length: 100 }, (_, k) => stayEntry({ id: 300 - k }));
    expect(occurrences(render({ overview: OVERVIEW, redemptions: { redemptions: full, hasMore: true } }), 'Showing the newest redemptions only.')).toBe(1);
    expect(occurrences(render({ overview: OVERVIEW, redemptions: { redemptions: full, hasMore: false } }), 'Showing the newest redemptions only.')).toBe(0);
    // No redemption: no section at all.
    expect(standalone(render({ overview: OVERVIEW, redemptions: { redemptions: [], hasMore: false } }), 'Redemptions')).toBe(0);
    expect(standalone(render({ overview: OVERVIEW }), 'Redemptions')).toBe(0);

    // The proposal: a price with a confirm control; a statement and no control otherwise.
    const view = (r: unknown) => renderToStaticMarkup(createElement(proposal as never, { read: r, busy: false, onConfirm: () => {} }));
    const offered = view({ outcome: 'read', errorCode: null, cashPrice: PRICE });
    expect(textOf(offered)).toContain('$' + PRICE);
    expect(offered).toContain('Use this price');
    for (const r of [{ outcome: 'read', errorCode: null, cashPrice: null }, { outcome: 'disabled', errorCode: null, cashPrice: null }, { outcome: 'error', errorCode: 'timeout', cashPrice: null }]) {
      const v = view(r);
      expect(textOf(v), r.outcome).not.toBe('');
      expect(v, r.outcome).not.toContain('Use this price');
      expect(v, r.outcome).not.toContain('<button');
    }

    // Elite progress: N of T, a dash of T, only a set control with no target, nothing without a hotel membership.
    const elite = itemsOf(sectionOf(html, 'Elite progress'));
    expect(elite).toHaveLength(3);
    expect(textOf(elite[0])).toContain('12 of 40 nights');
    expect(textOf(elite[1])).toContain('— of 30 nights');
    expect(textOf(elite[2])).toContain('Set a target for this year');
    expect(textOf(elite[2])).not.toMatch(/ of |—|(^|\s)0(\s|$)/);
    for (const line of elite) expect(textOf(line)).not.toMatch(/%|remaining|tier/i);
    expect(standalone(render({ overview: OVERVIEW, bookings: { ...BOOKINGS, nights: [] }, elite: ELITE }), 'Elite progress')).toBe(0);
    expect(standalone(render({ overview: OVERVIEW, elite: ELITE }), 'Elite progress')).toBe(0);

    // Source scans: each heading once in its file and in no other component; nothing forbidden.
    const files = { [REDEMPTIONS_FILE]: 'Redemptions', [ELITE_FILE]: 'Elite progress' };
    const components = readdirSync(join(WEB, 'components')).filter((f) => f.endsWith('.tsx')).map((f) => `components/${f}`);
    for (const [file, heading] of Object.entries(files)) {
      const text = read(file);
      expect(text, `${file} exists`).not.toBe('');
      expect(standalone(text, heading), `${heading} in ${file}`).toBe(1);
      for (const other of components.filter((f) => f !== file)) expect(standalone(read(other), heading), `${heading} in ${other}`).toBe(0);
      for (const banned of ['member_number', 'process.env', 'innerHTML', '.length}', 'Not mine', 'Ignore', 'toFixed', 'parseFloat', 'Math.round', 'toLocaleString', 'Intl.']) {
        expect(text, `${file} holds ${banned}`).not.toContain(banned);
      }
      expect(text, file).not.toMatch(/\b(total|count|miles|credits)\s*[:=]/i);
    }
    // The stays and flights sections keep their pinned phrases, once each, in their own files.
    const stays = read('components/LoyaltyStaysSection.tsx');
    for (const s of ['Add a stay', 'Save stay', 'Stays that need a membership', 'Add to this membership', 'Not mine', 'Ignore', 'Cancelled stays are not counted.']) expect(occurrences(stays, s), s).toBe(1);
    const flights = read('components/LoyaltyFlightsSection.tsx');
    for (const s of ['Add a flight', 'Save flight', 'Flights that need a membership', 'Add to this membership', 'Not mine', 'Ignore', 'Cancelled flights are not shown.']) expect(occurrences(flights, s), s).toBe(1);
  });
});
