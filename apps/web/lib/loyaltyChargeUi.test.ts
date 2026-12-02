// P8-42e2c — the stay-charge contract (U1) and the `Stay charges` section of /travel by static render
// and source scan (U2). No browser or jsdom here; what the page renders over real HTTP is the surface
// script's H20.
//
// U1 reads every contract export through a namespace import and asserts it is defined first, so an
// absent export is an assertion failure here, not a load error. U2 renders the real board with
// fabricated props. The component files are read only if they exist.
//
// EVERYTHING IS FABRICATED: ZQ42E names and codes, and amounts that are a repeated digit built from
// parts. A rendered amount is built as a dollar sign plus the string, never written with a dollar sign
// directly before a digit.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { z } from 'zod';
import * as loyalty from '@b8/contracts/loyalty';
import type { LoyaltyBookings, LoyaltyOverview } from '@b8/contracts/loyalty';
import TravelBoard from '@/components/TravelBoard';
import * as chargesSection from '@/components/LoyaltyChargesSection';

// The board's client components ask for a router; rendered to a string here, nothing navigates.
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {} }) }));

const WEB = fileURLToPath(new URL('../', import.meta.url));
const read = (f: string) => (existsSync(join(WEB, f)) ? readFileSync(join(WEB, f), 'utf8') : '');
const occurrences = (text: string, s: string) => text.split(s).length - 1;
const CHARGES_FILE = 'components/LoyaltyChargesSection.tsx';
const HEADING = 'Stay charges';
const CAP_LINE = 'Showing the newest stays only.';

/** A heading as text of its own: JSX text or a string literal holding exactly it. */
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

/** Every key an object schema can hold, at any depth (the contract test's walker). */
function keysOf(s: z.ZodType): string[] {
  const def = (s as unknown as { _zod: { def: Record<string, unknown> } })._zod.def;
  if (def.type === 'object') {
    const shape = def.shape as Record<string, z.ZodType>;
    return Object.entries(shape).flatMap(([k, v]) => [k, ...keysOf(v)]);
  }
  for (const inner of ['innerType', 'in', 'schema', 'element']) if (def[inner]) return keysOf(def[inner] as z.ZodType);
  if (def.type === 'union') return (def.options as z.ZodType[]).flatMap(keysOf);
  return [];
}

const CODE_CANARY = 'ZQ42ECODECANARY4';
const TEXT_CANARY = 'ZQ42E-MERCHANT-CANARY';
/** Amounts: a repeated digit, two integer digits and two decimals, built from parts. */
const A = (d: string) => [d.repeat(2), d.repeat(2)].join('.');
const AMOUNT_1 = A('1');
const AMOUNT_2 = A('2');
const AMOUNT_3 = A('3');

const ref = (transactionId: number, postedOn: string, amount: string, accountName = 'ZQ42E Card') => ({ transactionId, postedOn, amount, accountName });
const offer = (transactionId: number, postedOn: string, amount: string, onLinkedCard: boolean, accountName = 'ZQ42E Card') =>
  ({ ...ref(transactionId, postedOn, amount, accountName), onLinkedCard });

const base = (over: Record<string, unknown> = {}) => ({
  stayId: 21, membershipId: 2, programId: 3, property: 'ZQ42E Grand Springfield', maskedCode: '••••AB12',
  checkIn: '2026-05-10', checkOut: '2026-05-12', state: 'booked', ...over,
});
const matched = (over: Record<string, unknown> = {}) =>
  base({ match: 'matched', charge: ref(91, '2026-05-12', AMOUNT_1), source: 'auto', offers: [], ...over });
const offered = (over: Record<string, unknown> = {}) =>
  base({ match: 'offered', charge: null, source: null, offers: [offer(92, '2026-05-13', AMOUNT_2, true)], ...over });

// ─── The fabricated page ───────────────────────────────────────────────────────────────────────

const membership = (id: number, programId: number, name: string) => ({
  id, memberId: 5, memberDisplayName: name, programId, memberNumberMasked: null, tier: null, balance: null, unit: null,
  asOf: null, source: null, cardAccountId: null, cardAccountName: null, benefit: null, feeWatch: null, earn: null, earnEstimate: null, earnComparison: null,
});
const OVERVIEW = {
  members: [{ id: 5, displayName: 'ZQ42E Holder', userId: null }],
  programs: [{ id: 3, name: 'ZQ42E Hotels', kind: 'hotel', defaultUnit: 'points', aliases: [] }],
  cards: [{ programId: 3, programName: 'ZQ42E Hotels', programKind: 'hotel', memberships: [membership(2, 3, 'ZQ42E Holder')] }],
  instruments: [],
  cardAccounts: [],
  inbox: {
    configured: false, problem: 'unset', missing: [], retentionDays: 30, silenceDays: 45, lastCheck: null,
    senderDomains: [], coverage: [], forwarding: [], unknownSenders: [], unknownSenderTotal: 0, unattributed: 0,
  },
  inboxRead: { readable: false, lastRead: null, waiting: 0, failed: 0, needsAttentionTotal: 0, needsAttention: [], coverage: [], fromMail: [], screenshotDue: [] },
} as unknown as LoyaltyOverview;

const BOOKINGS: LoyaltyBookings = {
  year: 2026,
  nights: [{ membershipId: 2, nightsThisYear: 2 }],
  upcoming: [],
  completed: [{
    id: 1, membershipId: 2, programId: 3, property: null, maskedCode: '••••ARY1',
    checkIn: '2026-03-10', checkOut: '2026-03-12', nights: 2, state: 'booked', source: 'typed', award: true,
  }],
  queue: [],
};
const FLIGHTS = { airlineMembershipIds: [], upcoming: [], recent: [], queue: [] } as unknown as loyalty.LoyaltyFlights;
const REDEMPTIONS = {
  redemptions: [{
    kind: 'stay', id: 1, membershipId: 2, programId: 3, maskedCode: '••••ARY1', cashPrice: null, cashPriceSource: null,
    instrumentId: null, eligibleInstrumentIds: [], property: null, checkIn: '2026-03-10', checkOut: '2026-03-12',
  }],
  hasMore: false,
};
const ELITE = { progress: [{ membershipId: 2, targetNights: 40, nightsThisYear: 2 }] };

type Props = { overview: LoyaltyOverview; bookings?: LoyaltyBookings; flights?: loyalty.LoyaltyFlights; redemptions?: unknown; elite?: unknown; charges?: unknown };
const render = (props: Props) =>
  renderToStaticMarkup(createElement(TravelBoard as unknown as (p: Props) => ReturnType<typeof TravelBoard>, props)).replace(/<!-- -->/g, '');

/** A section's markup: its heading up to the end of its section element. */
const sectionOf = (html: string, heading: string) => {
  const start = html.indexOf(`>${heading}</h2>`);
  return start < 0 ? '' : html.slice(start, html.indexOf('</section>', start));
};
/** The top-level entries of the section: each starts with the stay line. */
const entriesOf = (section: string) => section.split('<li class="py-2 text-sm">').slice(1);
/** The visible text of some markup, tags removed. */
const textOf = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
/** Buttons by their exact label. */
const buttons = (html: string, label: string) => occurrences(html, `>${label}</button>`);

describe('stay charges (P8-42e2c)', () => {
  it('T42e2c-U1: the entry, the payload, the request and the answer refuse every shape the spec names, and no older schema moved', () => {
    const c = loyalty as Record<string, unknown>;
    expect([c.LOYALTY_CHARGES_MAX, c.LOYALTY_CHARGE_OFFERS_MAX, c.LOYALTY_CHARGE_WINDOW_AFTER_DAYS]).toEqual([50, 3, 7]);
    const E = 'LoyaltyStayChargeEntrySchema';
    // Matched with either source; offered with one to three, ordered offers; a cancelled matched stay.
    accepts(E, matched());
    accepts(E, matched({ source: 'confirmed' }));
    accepts(E, matched({ source: 'confirmed', state: 'cancelled', property: null }));
    accepts(E, offered());
    accepts(E, offered({ offers: [offer(95, '2026-05-14', AMOUNT_3, false), offer(94, '2026-05-13', AMOUNT_2, true), offer(93, '2026-05-13', AMOUNT_1, false)] }));
    // The match refines.
    refuses(E, matched({ offers: [offer(92, '2026-05-13', AMOUNT_2, true)] }), 'matched with offers');
    refuses(E, matched({ charge: null }), 'matched with no charge');
    refuses(E, matched({ source: null }), 'matched with no source');
    refuses(E, offered({ charge: ref(91, '2026-05-12', AMOUNT_1) }), 'offered with a charge');
    refuses(E, offered({ source: 'auto' }), 'offered with a source');
    refuses(E, offered({ offers: [] }), 'offered with no offers');
    refuses(E, offered({ state: 'cancelled' }), 'a cancelled stay offered');
    const four = [14, 13, 12, 11].map((d) => offer(90 + d, `2026-05-${d}`, AMOUNT_1, false));
    refuses(E, offered({ offers: four }), 'four offers');
    refuses(E, offered({ offers: [offer(92, '2026-05-13', AMOUNT_2, true), offer(92, '2026-05-13', AMOUNT_2, true)] }), 'duplicate offer ids');
    refuses(E, offered({ offers: [offer(92, '2026-05-12', AMOUNT_2, true), offer(93, '2026-05-13', AMOUNT_2, true)] }), 'offers oldest first');
    // The amount: canonical, positive decimal text only.
    const badAmounts: [string, unknown][] = [
      ['a JSON number', 11.11], ['a negative', `-${AMOUNT_1}`], ['zero', '0.00'], ['one decimal', AMOUNT_1.slice(0, -1)],
      ['three decimals', `${AMOUNT_1}1`], ['an exponent', '1.1e1'], ['a separator', ['1', '111'].join(',') + '.11'], ['a leading zero', `0${AMOUNT_1}`],
    ];
    for (const [what, amount] of badAmounts) {
      refuses(E, matched({ charge: { ...ref(91, '2026-05-12', AMOUNT_1), amount } }), `a charge amount as ${what}`);
      refuses(E, offered({ offers: [{ ...offer(92, '2026-05-13', AMOUNT_2, true), amount }] }), `an offer amount as ${what}`);
    }
    // No unknown key, and none that could carry ledger text or a full number, at the entry or within.
    for (const key of ['name', 'merchant', 'description', 'note', 'category', 'memberNumber', 'total']) {
      refuses(E, matched({ [key]: TEXT_CANARY }), `an entry with ${key}`);
      refuses(E, matched({ charge: { ...ref(91, '2026-05-12', AMOUNT_1), [key]: TEXT_CANARY } }), `a charge with ${key}`);
      refuses(E, offered({ offers: [{ ...offer(92, '2026-05-13', AMOUNT_2, true), [key]: TEXT_CANARY }] }), `an offer with ${key}`);
    }
    refuses(E, matched({ maskedCode: CODE_CANARY }), 'a full code in the masked field');
    const NEW = ['LoyaltyChargeRefSchema', 'LoyaltyChargeOfferSchema', E, 'LoyaltyStayChargesSchema', 'LoyaltyStayChargeRequestSchema',
      'LoyaltyStayChargeSchema', 'LoyaltyStayChargeResponseSchema'];
    for (const name of NEW) {
      const keys = keysOf(schema(name) as unknown as z.ZodType);
      for (const banned of ['name', 'merchant', 'description', 'note', 'category', 'memberNumber']) expect(keys, `${name} has ${banned}`).not.toContain(banned);
    }

    // The payload: hasMore only with exactly the cap, never more, newest check-in then stay id first.
    const P = 'LoyaltyStayChargesSchema';
    const full = Array.from({ length: 50 }, (_, k) => matched({ stayId: 300 - k }));
    accepts(P, { charges: full, hasMore: true }, 'fifty with hasMore');
    accepts(P, { charges: full, hasMore: false }, 'fifty without hasMore');
    accepts(P, { charges: [], hasMore: false }, 'an empty list');
    accepts(P, { charges: [matched({ stayId: 4, checkIn: '2026-05-10' }), offered({ stayId: 9, checkIn: '2026-05-01', checkOut: '2026-05-03' })], hasMore: false }, 'newest first');
    refuses(P, { charges: [...full, matched({ stayId: 1 })], hasMore: true }, 'fifty-one');
    refuses(P, { charges: full.slice(1), hasMore: true }, 'hasMore with forty-nine');
    refuses(P, { charges: [matched({ stayId: 1 }), matched({ stayId: 2 })], hasMore: false }, 'ids ascending on one check-in');
    refuses(P, { charges: [matched({ stayId: 4, checkIn: '2026-05-01', checkOut: '2026-05-03' }), matched({ stayId: 3 })], hasMore: false }, 'older check-in first');

    // The request: the three actions, strict per branch.
    const Q = 'LoyaltyStayChargeRequestSchema';
    for (const good of [{ action: 'confirm', transactionId: 9 }, { action: 'reject', transactionId: 9 }, { action: 'unlink' }]) accepts(Q, good);
    for (const bad of [{ action: 'pick', transactionId: 9 }, { action: 'confirm' }, { action: 'reject' }, { action: 'confirm', transactionId: 0 },
      { action: 'confirm', transactionId: -9 }, { action: 'reject', transactionId: 1.5 }, { action: 'confirm', transactionId: '9' },
      { action: 'unlink', transactionId: 9 }, { action: 'confirm', transactionId: 9, source: 'auto' }, { action: 'unlink', stayId: 2 }, {}]) refuses(Q, bad);

    // The answer and its envelope.
    accepts('LoyaltyStayChargeSchema', { charge: matched() });
    accepts('LoyaltyStayChargeSchema', { charge: offered() });
    accepts('LoyaltyStayChargeSchema', { charge: null });
    refuses('LoyaltyStayChargeSchema', {});
    const R = 'LoyaltyStayChargeResponseSchema';
    accepts(R, { success: false, error: { code: 'INVALID_INPUT', message: 'The request is not valid.' } });
    accepts(R, { success: true, data: { charge: null } });
    refuses(R, { success: true });
    expect(keysOf(schema(R) as unknown as z.ZodType)).not.toContain('memberNumber');

    // Nothing else moved: the twelve error codes, and the older payloads refuse the new keys.
    expect(loyalty.LoyaltyErrorCodeSchema.options).toHaveLength(12);
    const overview = JSON.parse(JSON.stringify(OVERVIEW));
    for (const key of ['charges', 'charge', 'offers']) {
      refuses('LoyaltyOverviewSchema', { ...overview, [key]: [] }, `the overview with ${key}`);
      refuses('LoyaltyBookingsSchema', { ...BOOKINGS, [key]: [] }, `bookings with ${key}`);
      refuses('LoyaltyFlightsSchema', { airlineMembershipIds: [], upcoming: [], recent: [], queue: [], [key]: [] }, `flights with ${key}`);
      refuses('LoyaltyRedemptionsSchema', { ...REDEMPTIONS, [key]: [] }, `redemptions with ${key}`);
      refuses('LoyaltyMembershipSchema', { ...membership(2, 3, 'ZQ42E Holder'), [key]: [] }, `a membership with ${key}`);
    }
  });

  it('T42e2c-U2: the section once and only with something to show; a date, the amount verbatim and an account; the right controls; masked codes; the cap sentence', () => {
    expect(typeof chargesSection.default, 'the section is exported').toBe('function');

    const charges = {
      charges: [
        // The full code and a text canary ride along under keys no component reads, to prove they never render.
        matched({ stayId: 23, checkIn: '2026-06-01', checkOut: '2026-06-03', confirmationCode: CODE_CANARY, merchant: TEXT_CANARY }),
        matched({ stayId: 22, checkIn: '2026-05-20', checkOut: '2026-05-22', source: 'confirmed', charge: ref(96, '2026-05-21', AMOUNT_3, 'ZQ42E Checking') }),
        offered({
          stayId: 21, property: null, offers: [offer(95, '2026-05-14', AMOUNT_3, false, 'ZQ42E Checking'), offer(94, '2026-05-13', AMOUNT_2, true)],
          description: TEXT_CANARY,
        }),
      ],
      hasMore: false,
    };
    const html = render({ overview: OVERVIEW, bookings: BOOKINGS, flights: FLIGHTS, redemptions: REDEMPTIONS, elite: ELITE, charges });
    expect(standalone(html, HEADING)).toBe(1);
    expect(html).not.toContain(CODE_CANARY);
    expect(html).not.toContain(TEXT_CANARY);
    expect(html).not.toContain(CAP_LINE);
    // The section is its own: not inside any sibling section, and after the redemptions.
    for (const inner of ['Hotel stays', 'Redemptions', 'Elite progress']) {
      const s = sectionOf(html, inner);
      expect(s, inner).not.toBe('');
      expect(s, inner).not.toContain(`>${HEADING}<`);
    }
    expect(html.indexOf('>Redemptions</h2>')).toBeLessThan(html.indexOf(`>${HEADING}</h2>`));

    const [auto, mine, offers] = entriesOf(sectionOf(html, HEADING));
    // A matched entry: the stay, the charge's date, amount and account, who linked it, an unlink and no confirm.
    expect(textOf(auto)).toContain('ZQ42E Grand Springfield · 2026-06-01 to 2026-06-03 · ••••AB12');
    expect(textOf(auto)).toContain(`2026-05-12 · ${'$' + AMOUNT_1} · ZQ42E Card`);
    expect(textOf(auto)).toContain('Matched automatically');
    expect(textOf(auto)).not.toContain('Matched by you');
    expect([buttons(auto, 'Unlink'), buttons(auto, 'Confirm'), buttons(auto, 'Not this one')]).toEqual([1, 0, 0]);
    expect(textOf(mine)).toContain(`2026-05-21 · ${'$' + AMOUNT_3} · ZQ42E Checking`);
    expect(textOf(mine)).toContain('Matched by you');
    expect(textOf(mine)).not.toContain('Matched automatically');
    expect([buttons(mine, 'Unlink'), buttons(mine, 'Confirm')]).toEqual([1, 0]);
    // An offered entry: one Confirm and one "Not this one" per offer, the linked-card note only where flagged.
    expect(textOf(offers)).toContain('Property not stated · 2026-05-10 to 2026-05-12 · ••••AB12');
    expect([buttons(offers, 'Confirm'), buttons(offers, 'Not this one'), buttons(offers, 'Unlink')]).toEqual([2, 2, 0]);
    const rows = offers.split('<li').slice(1);
    expect(rows).toHaveLength(2);
    expect(textOf(rows[0])).toContain(`2026-05-14 · ${'$' + AMOUNT_3} · ZQ42E Checking`);
    expect(rows[0]).not.toContain('On the linked card');
    expect(textOf(rows[1])).toContain(`2026-05-13 · ${'$' + AMOUNT_2} · ZQ42E Card`);
    expect(occurrences(rows[1], 'On the linked card')).toBe(1);
    expect(occurrences(sectionOf(html, HEADING), 'On the linked card')).toBe(1);
    // No amount is ever a zero or a formatted figure.
    expect(textOf(sectionOf(html, HEADING))).not.toMatch(/(^|[^0-9.])0(\.00)?([^0-9]|$)/);
    // A cancelled stay's confirmed link shows the stay as cancelled.
    const cancelled = render({ overview: OVERVIEW, charges: { charges: [matched({ state: 'cancelled', source: 'confirmed' })], hasMore: false } });
    expect(textOf(sectionOf(cancelled, HEADING))).toContain('· ••••AB12 · cancelled');

    // The cap's sentence: exactly once with hasMore, never without; it has no number.
    const full = Array.from({ length: 50 }, (_, k) => matched({ stayId: 300 - k }));
    expect(occurrences(render({ overview: OVERVIEW, charges: { charges: full, hasMore: true } }), CAP_LINE)).toBe(1);
    expect(occurrences(render({ overview: OVERVIEW, charges: { charges: full, hasMore: false } }), CAP_LINE)).toBe(0);
    expect(CAP_LINE).not.toMatch(/\d/);
    // Nothing to show: no heading and none of the section's phrases.
    for (const empty of [render({ overview: OVERVIEW, charges: { charges: [], hasMore: false } }), render({ overview: OVERVIEW })]) {
      for (const phrase of [HEADING, 'Matched automatically', 'Matched by you', 'On the linked card', 'Not this one', CAP_LINE, '>Unlink<', '>Confirm<']) {
        expect(empty, phrase).not.toContain(phrase);
      }
    }

    // Source scans: the heading once in its file and in no other component; nothing forbidden.
    const text = read(CHARGES_FILE);
    expect(text, `${CHARGES_FILE} exists`).not.toBe('');
    expect(standalone(text, HEADING)).toBe(1);
    expect(occurrences(text, HEADING)).toBe(1);
    const components = readdirSync(join(WEB, 'components')).filter((f) => /\.tsx?$/.test(f)).map((f) => `components/${f}`);
    for (const other of components.filter((f) => f !== CHARGES_FILE)) expect(occurrences(read(other), HEADING), other).toBe(0);
    for (const banned of ['member_number', 'process.env', 'innerHTML', '.length}', 'Not mine', 'Ignore', 'toFixed', 'parseFloat', 'Math.round', 'toLocaleString', 'Intl.']) {
      expect(text, `${CHARGES_FILE} holds ${banned}`).not.toContain(banned);
    }
    expect(text).not.toMatch(/\b(total|count|miles|credits)\s*[:=]/i);
    // The four sibling sections keep their pinned phrases, once each, in their own files.
    const stays = read('components/LoyaltyStaysSection.tsx');
    for (const s of ['Add a stay', 'Save stay', 'Stays that need a membership', 'Add to this membership', 'Not mine', 'Ignore', 'Cancelled stays are not counted.']) expect(occurrences(stays, s), s).toBe(1);
    const flights = read('components/LoyaltyFlightsSection.tsx');
    for (const s of ['Add a flight', 'Save flight', 'Flights that need a membership', 'Add to this membership', 'Not mine', 'Ignore', 'Cancelled flights are not shown.']) expect(occurrences(flights, s), s).toBe(1);
    expect(standalone(read('components/LoyaltyRedemptionsSection.tsx'), 'Redemptions')).toBe(1);
    expect(standalone(read('components/LoyaltyEliteSection.tsx'), 'Elite progress')).toBe(1);
  });
});
