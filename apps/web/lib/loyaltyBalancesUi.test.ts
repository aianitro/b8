// P8-42i — /travel as tabs and one balances table, by static render of the real board (T42i-U2 to U4).
// No browser and no jsdom here (the repo has no DOM renderer): each membership row is one element with
// `data-membership-id`, each mark carries `data-attention`, and a row's expansion is in the markup
// whether or not it is open, hidden by the `hidden` attribute, so a string render can see what every
// row holds. What the page serves over real HTTP is the surface script's H11 to H22.
//
// The board is always rendered with a fixed `today`, so the age words are fixed too; nothing here reads
// a clock. Every mark under test comes from a server list or flag in the fixture, and the fixture also
// carries the data a client-side rule WOULD mark (a 400-day-old reading, a past-dated instrument, a
// 400-day-old transfer side) with no server mark, to prove no such rule exists.
//
// EVERYTHING IS FABRICATED: ZQ42I names, small whole numbers, ids made up here.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { LoyaltyExpiry, LoyaltyFinding, LoyaltyOverview, LoyaltyTransfer, LoyaltyTransfers } from '@b8/contracts/loyalty';
import TravelBoard from '@/components/TravelBoard';
import { inlineBalanceRequest, inlinePrefill, saveInlineBalance } from '@/components/LoyaltyInlineBalance';

// The board's client components ask for a router; rendered to a string here, nothing navigates.
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {} }) }));

const WEB = fileURLToPath(new URL('../', import.meta.url));
const read = (f: string) => (existsSync(join(WEB, f)) ? readFileSync(join(WEB, f), 'utf8') : '');
const occurrences = (text: string, s: string) => text.split(s).length - 1;
const textOf = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

const TODAY = '2026-06-10';
const REASON = 'The inbox is not bringing balances for this program.';

// ─── The fabricated household ─────────────────────────────────────────────────────────────────────
//
// Six memberships A to F: a hotel program (A, B), an airline (C, D) and a card-points program whose
// card lists F before E, so E is not its program's first membership (a finding wrongly attached to a
// program's first row would land on F) and E's program has a second member.

const A = 11, B = 12, C = 21, D = 22, E = 31, F = 32;
const FULL_NUMBER_CANARY = 'ZQ42IFULLNUMBER0042';

const membership = (id: number, programId: number, name: string, over: Record<string, unknown> = {}) => ({
  id, memberId: id + 100, memberDisplayName: name, programId, memberNumberMasked: null, tier: null, balance: null, unit: null,
  asOf: null, source: null, cardAccountId: null, cardAccountName: null, benefit: null, feeWatch: null, earn: null, earnEstimate: null, earnComparison: null,
  ...over,
});
const reading = (balance: string, unit: string, asOf: string, source: string) => ({ balance, unit, asOf, source });
const PROGRAMS = [
  { id: 1, name: 'ZQ42I Harbour Hotels', kind: 'hotel', defaultUnit: 'points', aliases: ['ZQ42I Harbour'] },
  { id: 2, name: 'ZQ42I Wings', kind: 'airline', defaultUnit: 'miles', aliases: [] },
  { id: 3, name: 'ZQ42I Bank Points', kind: 'card_currency', defaultUnit: 'points', aliases: [] },
];
const CARDS = [
  { programId: 1, programName: 'ZQ42I Harbour Hotels', programKind: 'hotel', memberships: [
    membership(A, 1, 'ZQ42I Ana', {
      ...reading('5', 'points', TODAY, 'email'), tier: 'ZQ42I Gold', memberNumberMasked: '••••0042',
      // A full-number canary under a key no component reads (the overview never carries the full number);
      // it must never reach the html.
      memberNumber: FULL_NUMBER_CANARY,
      cardAccountId: 'zq42i-card', cardAccountName: 'ZQ42I Travel Card',
      benefit: { kind: 'free_night', description: 'ZQ42I Night Benefit', windowDays: 60 },
      feeWatch: { feeDate: '2026-01-05', expectedBy: '2026-03-06', state: 'awaiting' },
      earn: { baseRate: '1.0000', rules: [] },
    }),
    // 400 days old, not listed; a long count (seven digits, fabricated) read from a screenshot.
    membership(B, 1, 'ZQ42I Ben', reading('1234567', 'points', '2025-05-06', 'screenshot')),
  ] },
  { programId: 2, programName: 'ZQ42I Wings', programKind: 'airline', memberships: [
    membership(C, 2, 'ZQ42I Cleo'), // no reading, not listed
    membership(D, 2, 'ZQ42I Dan'), // no reading, listed
  ] },
  { programId: 3, programName: 'ZQ42I Bank Points', programKind: 'card_currency', memberships: [
    membership(F, 3, 'ZQ42I Finn', reading('3', 'points', '2026-06-09', 'import')),
    membership(E, 3, 'ZQ42I Eve', reading('0', 'points', '2026-05-29', 'typed')), // a zero reading
  ] },
];
const overviewWith = (screenshotDue: number[], cards: unknown[] = CARDS) => ({
  members: [], programs: PROGRAMS, cards,
  // A past-dated instrument on B that no finding names: it must mark nothing.
  instruments: [
    { id: 9, membershipId: B, kind: 'free_night', description: 'ZQ42I Old Night', issuedOn: null, expiresOn: '2025-01-01', usedOn: null, source: 'typed' },
    // P8-42i6: A holds three unused (listed here out of order; 8 has the server's finding), C only a used
    // one, F one unused. B's past-dated one above is unused too.
    { id: 10, membershipId: A, kind: 'other', description: 'ZQ42I Lounge Pass', issuedOn: null, expiresOn: null, usedOn: null, source: 'typed' },
    { id: 12, membershipId: A, kind: 'travel_credit', description: 'ZQ42I Dining Credit', issuedOn: null, expiresOn: '2026-07-01', usedOn: null, source: 'typed' },
    { id: 8, membershipId: A, kind: 'travel_credit', description: 'ZQ42I Spa Credit', issuedOn: null, expiresOn: '2026-06-13', usedOn: null, source: 'typed' },
    { id: 11, membershipId: C, kind: 'free_night', description: 'ZQ42I Spent Night', issuedOn: null, expiresOn: '2026-09-01', usedOn: '2026-05-01', source: 'typed' },
    { id: 13, membershipId: F, kind: 'companion_fare', description: 'ZQ42I Companion Pass', issuedOn: null, expiresOn: '2026-08-01', usedOn: null, source: 'typed' },
  ],
  cardAccounts: [{ id: 'zq42i-spare', name: 'ZQ42I Spare Card' }],
  inbox: {
    configured: false, problem: 'unset', missing: [], retentionDays: 30, silenceDays: 45, lastCheck: null,
    senderDomains: [], coverage: [], forwarding: [], unknownSenders: [], unknownSenderTotal: 0, unattributed: 0,
  },
  inboxRead: {
    readable: false, lastRead: null, waiting: 0, failed: 0, needsAttentionTotal: 0, needsAttention: [], coverage: [],
    fromMail: [{ membershipId: E, receivedOn: '2026-06-01', expiryWarnings: [], instruments: [{ kind: 'free_night', expiresOn: '2026-09-30' }] }],
    screenshotDue,
  },
}) as unknown as LoyaltyOverview;
const OVERVIEW = overviewWith([A, D, 999]); // 999 is no membership: skipped, never guessed

const finding = (kind: LoyaltyFinding['kind'], membershipId: number, programId: number, over: Partial<LoyaltyFinding> = {}): LoyaltyFinding => ({
  kind, programId, membershipId, instrumentId: null, daysLeft: null, dueOn: '2026-07-10', lastActivityOn: null, description: null, ...over,
});
const LAPSE_E = finding('inactivity', E, 3, { daysLeft: 30, lastActivityOn: '2024-07-10' });
const EXPIRY_A = finding('instrument_expiry', A, 1, { instrumentId: 8, daysLeft: 3, description: 'ZQ42I Spa Credit', dueOn: '2026-06-13' });
const MISSING_A = finding('certificate_missing', A, 1, { dueOn: '2026-05-01' });
const EXPIRY: LoyaltyExpiry = { findings: [EXPIRY_A, LAPSE_E, MISSING_A], hasMore: false, rules: [{ programId: 3, months: 18 }] };

const side = (membershipId: number | null, programId: number, date: string) => ({ programId, membershipId, amount: '4', date, source: membershipId === null ? 'email' : 'typed' });
const transfer = (id: number, over: Partial<LoyaltyTransfer>): LoyaltyTransfer =>
  ({ id, state: 'open', overdue: false, from: null, to: null, partners: [], canRemove: true, ...over }) as LoyaltyTransfer;
const TRANSFERS: LoyaltyTransfers = {
  transfers: [
    transfer(1, { overdue: true, to: side(F, 3, '2026-05-20') as LoyaltyTransfer['to'] }),
    transfer(2, { from: side(B, 1, '2025-05-06') as LoyaltyTransfer['from'] }), // 400 days old, not flagged
    transfer(3, { overdue: true, from: side(null, 2, '2026-05-01') as LoyaltyTransfer['from'], canRemove: false }), // unplaced
    transfer(4, { state: 'complete', from: side(A, 1, '2026-05-01') as LoyaltyTransfer['from'], to: side(E, 3, '2026-05-03') as LoyaltyTransfer['to'] }),
  ],
  hasMore: false,
};

type Props = Record<string, unknown>;
const render = (props: Props = {}) =>
  renderToStaticMarkup(createElement(TravelBoard as unknown as (p: Props) => ReturnType<typeof TravelBoard>, {
    overview: OVERVIEW, expiry: EXPIRY, transfers: TRANSFERS, today: TODAY, ...props,
  })).replace(/<!-- -->/g, '');

/** Each row element's markup, by membership id, in page order: from its opening tag to the next row. */
function rows(html: string): Map<number, string> {
  const at = [...html.matchAll(/<div data-membership-id="(\d+)"/g)];
  return new Map(at.map((m, i) => [Number(m[1]), html.slice(m.index, i + 1 < at.length ? at[i + 1].index : html.length)]));
}
const rowIds = (html: string) => [...html.matchAll(/data-membership-id="(\d+)"/g)].map((m) => Number(m[1]));
/** A chip's text by its filter value, and whether it is the active one. */
/**
 * A chip's text content (what a screen reader and `textContent` give: tags removed, nothing added; since
 * P8-42i9 a kind chip's word is a visually hidden span beside its icon), its href, whether it is active,
 * and its attributes and inner markup.
 */
function chip(html: string, value: string): { text: string; href: string; active: boolean; attrs: string; inner: string } | null {
  const m = html.match(new RegExp(`<a ([^>]*data-filter="${value}"[^>]*)>([\\s\\S]*?)</a>`));
  if (!m) return null;
  return { text: m[2].replace(/<[^>]+>/g, ''), href: m[1].match(/href="([^"]*)"/)?.[1] ?? '', active: /aria-current="true"/.test(m[1]), attrs: m[1], inner: m[2] };
}
const tabLinks = (html: string) => [...html.matchAll(/<a ([^>]*data-tab="([a-z]+)"[^>]*)>/g)].map((m) => ({ tab: m[2], attrs: m[1] }));
/** The markup of the cells (everything before the row's expansion). */
const cellsOf = (row: string) => row.slice(0, row.indexOf(' hidden=""'));
/** The desktop Program column's cells (drawn on a group's first visible row only), joined. */
/** The class naming the lucide icon of the first svg in some markup (e.g. `lucide-hotel`). */
const row0Svg = (markup: string) => markup.match(/<svg [^>]*class="[^"]*\b(lucide-(?!icon\b)[a-z-]+)/)?.[1] ?? null;
const programCells = (html: string) => [...html.matchAll(/<div data-cell="program"[^>]*>([\s\S]*?)<\/div><div data-cell="phone-program"/g)].map((m) => m[1]).join('|');
/** A row's phone line-one program name (A2: on every row below the table breakpoint). */
// (P8-42i10: the name is the last span, after the kind's icon and its hidden word.)
const phoneProgram = (row: string) => row.match(/<div data-cell="phone-program" title="[^"]*" class="[^"]*\bsm:hidden\b[^"]*">[\s\S]*?<span class="min-w-0 truncate">([^<]*)<\/span><\/div>/)?.[1] ?? null;
/**
 * The kind icon and hidden word in front of a program name (P8-42i10): the `data-kind` of the leading
 * svg (null when the cell does not start with one) and the sr-only word that follows it.
 */
function kindLead(cell: string): { kind: string; hidden: boolean; word: string; name: string } | null {
  const m = cell.match(/^<svg [^>]*?aria-hidden="true"[^>]*?class="([^"]*)"[^>]*?data-kind="([a-z_]+)"[^>]*>[\s\S]*?<\/svg><span class="sr-only">([^<]*)<\/span><span class="min-w-0 truncate">([^<]*)<\/span>$/)
    ?? cell.match(/^<svg [^>]*?class="([^"]*)"[^>]*?aria-hidden="true"[^>]*?data-kind="([a-z_]+)"[^>]*>[\s\S]*?<\/svg><span class="sr-only">([^<]*)<\/span><span class="min-w-0 truncate">([^<]*)<\/span>$/);
  return m ? { kind: m[2], hidden: m[1].split(' ').includes('text-gray-400') && m[1].split(' ').includes('shrink-0'), word: m[3], name: m[4] } : null;
}
/** The markup of the row's expansion. */
const expansionOf = (row: string) => row.slice(row.indexOf(' hidden=""'));

describe('/travel as tabs and one balances table (P8-42i)', () => {
  it('T42i-U2: the dot, the expiry words and the transfer tag come from the server alone; the chips count rows; nothing amber above the table', () => {
    const html = render();
    const r = rows(html);
    expect([...r.keys()]).toEqual([A, B, C, D, F, E]);

    // (a) A is listed and read today: one dot, named exactly.
    expect(occurrences(r.get(A)!, 'data-attention="screenshot"')).toBe(1);
    expect(r.get(A)!).toMatch(/<span data-attention="screenshot" role="img" aria-label="Balance needs a screenshot"/);
    expect(textOf(cellsOf(r.get(A)!))).toContain('today');
    // (b) B is 400 days old and not listed: no dot, whatever the age words say.
    expect(r.get(B)!).not.toContain('data-attention');
    expect(textOf(cellsOf(r.get(B)!))).toContain('13 months ago');
    // (c) C has no reading and is not listed: no dot, a dash for Balance and Updated, never a zero.
    expect(r.get(C)!).not.toContain('data-attention');
    expect(occurrences(textOf(cellsOf(r.get(C)!)), '—')).toBeGreaterThanOrEqual(2);
    expect(textOf(cellsOf(r.get(C)!))).not.toMatch(/(^|\s)0(\s|$)/);
    // (d) D is listed with no reading: the dot, the dashes, and the reason sentence once in its expansion.
    expect(occurrences(r.get(D)!, 'data-attention="screenshot"')).toBe(1);
    expect(textOf(cellsOf(r.get(D)!))).not.toMatch(/(^|\s)0(\s|$)/);
    expect(occurrences(expansionOf(r.get(D)!), REASON)).toBe(1);
    expect(occurrences(html, REASON)).toBe(2); // A and D, the listed rows, and nowhere else
    expect(occurrences(rows(render({ overview: overviewWith([]) })).get(D)!, 'data-attention')).toBe(0);

    // (e) Each finding on its own membership's row; E's program has a second member, F, who is not marked.
    const expiryIn = (id: number) => [...r.get(id)!.matchAll(/data-attention="expiry"[^>]*>([^<]*)</g)].map((m) => m[1]);
    expect(expiryIn(E)).toEqual(['membership lapses in 30 days without activity']);
    expect(expiryIn(F)).toEqual([]);
    // Two findings on A, in payload order; the missing certificate has no count.
    expect(expiryIn(A)).toEqual(['a certificate or credit expires in 3 days', 'the annual certificate has not arrived']);
    expect(expiryIn(A)[1]).not.toMatch(/\d/);
    // B's past-dated instrument has no finding, so nothing marks B.
    expect(expiryIn(B)).toEqual([]);
    expect(occurrences(html, 'data-attention="expiry"')).toBe(3);
    expect(r.get(A)!).toMatch(/text-amber-700[^>]*>a certificate or credit expires in 3 days/);

    // (f) The overdue transfer placed on F tags F only; the stale unflagged, the unplaced and the complete ones tag nothing.
    expect(occurrences(r.get(F)!, 'data-attention="transfer"')).toBe(1);
    expect(r.get(F)!).toMatch(/data-attention="transfer"[^>]*>Transfer past its usual delay</);
    expect(occurrences(html, 'data-attention="transfer"')).toBe(1);
    for (const word of ['overdue', 'received']) expect(html.slice(0, html.indexOf('data-membership-id')), word).not.toContain(word);
    expect(r.get(F)!).not.toMatch(/overdue|received/);

    // (g) The chips: All, one per kind present, Needs attention counting marked ROWS (A, D, E, F; A has three marks).
    expect(chip(html, 'all')?.text).toBe('All 6');
    expect(chip(html, 'hotel')?.text).toBe('Hotels 2');
    expect(chip(html, 'airline')?.text).toBe('Airlines 2');
    expect(chip(html, 'card_currency')?.text).toBe('Card points 2');
    for (const absent of ['travel_cash', 'car', 'other']) expect(chip(html, absent), absent).toBeNull();
    expect(chip(html, 'attention')?.text).toBe('Needs attention 4');
    // P8-42i9: a kind chip shows an icon and its count; the word is a visually hidden label and the
    // chip's title, so its text content is still `<Label> <count>`. All and Needs attention keep words.
    for (const [value, label, n] of [['hotel', 'Hotels', 2], ['airline', 'Airlines', 2], ['card_currency', 'Card points', 2]] as const) {
      const c = chip(html, value)!;
      expect(c.attrs, value).toContain(`title="${label}"`);
      expect(c.inner, value).toMatch(/^<svg [^>]*aria-hidden="true"/);
      expect(c.inner, value).toContain(`<span class="sr-only">${label}</span><span> ${n}</span>`);
      expect(c.inner.replace(/<svg[\s\S]*?<\/svg>/, '').replace(/<span class="sr-only">[^<]*<\/span>/, '').replace(/<[^>]+>/g, '').trim(), `${value}: only the count is visible`).toBe(String(n));
    }
    for (const value of ['all', 'attention']) {
      expect(chip(html, value)!.inner, value).not.toContain('<svg');
      expect(chip(html, value)!.inner, value).not.toContain('sr-only');
    }
    expect(html).not.toContain('Needs attention:');
    // No marks at all: the chip is still drawn, with 0; All still counts.
    const quiet = render({ overview: overviewWith([]), expiry: { findings: [], hasMore: false, rules: [] }, transfers: { transfers: [], hasMore: false } });
    expect(chip(quiet, 'attention')?.text).toBe('Needs attention 0');
    expect(chip(quiet, 'all')?.text).toBe('All 6');
    // A different day changes the age words and no count.
    const later = render({ today: '2029-01-01' });
    expect(chip(later, 'attention')?.text).toBe('Needs attention 4');
    expect(occurrences(later, 'data-attention="screenshot"')).toBe(2);

    // (h) Nothing amber, and no mark, before the first row.
    const top = html.slice(0, html.indexOf('data-membership-id'));
    expect(top).not.toContain('amber');
    expect(top).not.toContain('Needs a screenshot');
    expect(top).not.toContain('data-attention');

    // (i) The cap sentence once with hasMore, never without.
    expect(occurrences(render({ expiry: { ...EXPIRY, hasMore: true } }), 'Showing the soonest findings only.')).toBe(1);
    expect(occurrences(html, 'Showing the soonest findings only.')).toBe(0);
  });

  it('T42i-U3: tabs and filter from the URL, the groups and their first rows, one row per membership, the cells', () => {
    // (a) Every unusable tab value opens Balances, with aria-current on its link alone.
    for (const tab of [undefined, '', 'elite', 'Trips', ['trips', 'inbox']]) {
      const html = render(tab === undefined ? {} : { tab });
      expect(rowIds(html), String(tab)).toEqual([A, B, C, D, F, E]);
      const current = tabLinks(html).filter((t) => t.attrs.includes('aria-current'));
      expect(current.map((t) => [t.tab, /aria-current="page"/.test(t.attrs)])).toEqual([['balances', true]]);
    }
    expect(tabLinks(render()).map((t) => t.attrs.match(/href="([^"]*)"/)?.[1])).toEqual([
      '/travel?tab=balances', '/travel?tab=trips', '/travel?tab=certificates', '/travel?tab=inbox',
    ]);
    // Trips: the per-trip sections in their order, each under its own rule, and no table.
    const bookings = { year: 2026, nights: [{ membershipId: A, nightsThisYear: 2 }], upcoming: [], completed: [], queue: [] };
    const flights = { airlineMembershipIds: [C], upcoming: [], recent: [], queue: [] };
    const redemptions = { redemptions: [{ kind: 'stay', id: 1, membershipId: A, programId: 1, maskedCode: '••••RD01', cashPrice: null, cashPriceSource: null, instrumentId: null, eligibleInstrumentIds: [], property: null, checkIn: '2026-03-10', checkOut: '2026-03-12' }], hasMore: false };
    // An offered charge, its amount built from parts (a repeated digit), as the charge tests build theirs.
    const amount = ['44', '44'].join('.');
    const charges = { charges: [{
      stayId: 5, membershipId: A, programId: 1, property: null, maskedCode: '••••AB12', checkIn: '2026-05-10', checkOut: '2026-05-12', state: 'booked',
      match: 'offered', charge: null, source: null, offers: [{ transactionId: 7, postedOn: '2026-05-11', amount, accountName: 'ZQ42I Checking', onLinkedCard: false }],
    }], hasMore: false };
    const trips = render({ tab: 'trips', bookings, flights, redemptions, charges });
    const order = ['>Hotel stays<', '>Flights<', '>Redemptions<', '>Stay charges<', '>Point transfers<'].map((h) => trips.indexOf(h));
    for (const i of order) expect(i).toBeGreaterThan(-1);
    expect(order).toEqual([...order].sort((x, y) => x - y));
    expect(trips).not.toContain('data-membership-id');
    expect(trips).not.toContain('data-filter');
    expect(tabLinks(trips).find((t) => /aria-current/.test(t.attrs))?.tab).toBe('trips');
    // With nothing to draw, every section keeps its own rule and the tab still has its one line.
    const emptyTrips = render({ tab: 'trips', transfers: undefined });
    for (const h of ['Hotel stays', '>Flights<', '>Redemptions<', 'Point transfers']) expect(emptyTrips, h).not.toContain(h);
    expect(occurrences(emptyTrips, 'Nothing here yet.')).toBe(1);
    const certificates = render({ tab: 'certificates' });
    expect(certificates).toContain('Certificates &amp; credits');
    expect(certificates).toContain('ZQ42I Old Night');
    for (const other of ['data-membership-id', 'Point transfers', 'Loyalty inbox']) expect(certificates, other).not.toContain(other);
    const inbox = render({ tab: 'inbox' });
    expect(inbox).toContain('Loyalty inbox');
    // The reading queue's own heading and its empty line (its counted form, `Needs attention: `, needs a queue).
    expect(inbox).toContain('>Needs attention</h3>');
    expect(inbox).toContain('Nothing needs attention');
    expect(inbox).not.toContain('data-membership-id');
    expect(inbox).not.toContain('Certificates &amp; credits');

    // (b) The removed sections are gone from every tab.
    for (const tab of ['balances', 'trips', 'certificates', 'inbox']) {
      const html = render({ tab, bookings, flights, redemptions, charges, elite: { progress: [{ membershipId: A, targetNights: 40, nightsThisYear: 2 }] } });
      for (const gone of ['Needs a screenshot', 'Expiry watch', 'Elite progress', 'Nothing is close to expiring', '>Inactivity rules<', 'of 40 nights', 'Set a target for this year']) {
        expect(html, `${gone} on ${tab}`).not.toContain(gone);
      }
    }

    // (c) A filter shows its rows only; the chips keep their unfiltered counts; the first visible row is marked.
    const hotels = render({ filter: 'hotel' });
    expect(rowIds(hotels)).toEqual([A, B]);
    expect(chip(hotels, 'all')?.text).toBe('All 6');
    expect(chip(hotels, 'attention')?.text).toBe('Needs attention 4');
    expect(chip(hotels, 'hotel')?.active).toBe(true);
    expect(chip(hotels, 'all')?.active).toBe(false);
    const attention = render({ filter: 'attention' });
    expect(rowIds(attention)).toEqual([A, D, F, E]);
    // D is the airline's second membership, and the first VISIBLE one: it carries the marker and the name.
    expect(rows(attention).get(D)!).toMatch(/^<div data-membership-id="22" data-group-first="true"/);
    expect(occurrences(programCells(attention), 'ZQ42I Wings')).toBe(1);
    // A2: on the phone every row's line one names its program, the filtered group's first visible row
    // (D) and a non-first member (E) included.
    expect([A, D, F, E].map((id) => phoneProgram(rows(attention).get(id)!))).toEqual(['ZQ42I Harbour Hotels', 'ZQ42I Wings', 'ZQ42I Bank Points', 'ZQ42I Bank Points']);
    expect(occurrences(attention, 'data-group-first="true"')).toBe(3);
    expect(rows(attention).get(E)!).not.toContain('data-group-first');
    // A filter with nothing to show: one sentence, no row, the chips still there.
    const noHotel = render({ overview: overviewWith([], CARDS.slice(1)), filter: 'hotel' });
    expect(rowIds(noHotel)).toEqual([]);
    expect(noHotel).toContain('Nothing matches this filter.');
    expect(chip(noHotel, 'all')?.text).toBe('All 4');
    // An unknown or repeated filter shows every row.
    for (const filter of ['elite', 'Hotel', ['hotel', 'car']]) expect(rowIds(render({ filter })), String(filter)).toEqual([A, B, C, D, F, E]);
    // The chip and tab hrefs are the exact strings, and the filter never rides on a tab link.
    expect(chip(html0(), 'all')?.href).toBe('/travel?tab=balances');
    expect(chip(html0(), 'card_currency')?.href).toBe('/travel?tab=balances&amp;filter=card_currency');
    expect(chip(html0(), 'attention')?.href).toBe('/travel?tab=balances&amp;filter=attention');
    expect(tabLinks(hotels).some((t) => t.attrs.includes('filter'))).toBe(false);

    // (d) Grouping: each program's name once, on its group's first row, in the order of the cards.
    const all = html0();
    // (The program edit panel inside every row's hidden expansion carries the name as its editable value;
    // what is drawn in the table is the cells.)
    // A2: the once-per-group count is the desktop Program column's; the phone line one names the
    // program on every row (it is hidden from the table breakpoint up).
    for (const name of ['ZQ42I Harbour Hotels', 'ZQ42I Wings', 'ZQ42I Bank Points']) expect(occurrences(textOf(programCells(all)), name), name).toBe(1);
    expect(occurrences(all, 'data-cell="program"')).toBe(3);
    expect([A, B, C, D, F, E].map((id) => phoneProgram(rows(all).get(id)!))).toEqual([
      'ZQ42I Harbour Hotels', 'ZQ42I Harbour Hotels', 'ZQ42I Wings', 'ZQ42I Wings', 'ZQ42I Bank Points', 'ZQ42I Bank Points',
    ]);
    // Line two starts with the member, on every row.
    const lineTwoFirst = (row: string) => row.match(/sm:contents[^"]*"><div[^>]*><span[^>]*>([^<]*)<\/span>/)?.[1] ?? null;
    expect([A, B, C, D, F, E].map((id) => lineTwoFirst(rows(all).get(id)!))).toEqual(['ZQ42I Ana', 'ZQ42I Ben', 'ZQ42I Cleo', 'ZQ42I Dan', 'ZQ42I Finn', 'ZQ42I Eve']);
    expect(occurrences(all, 'data-group-first="true"')).toBe(3);
    const r = rows(all);
    expect([A, C, F].map((id) => r.get(id)!.includes('data-group-first="true"'))).toEqual([true, true, true]);
    expect([B, D, E].map((id) => r.get(id)!.includes('data-group-first'))).toEqual([false, false, false]);
    expect(r.get(A)!.indexOf('ZQ42I Harbour Hotels')).toBeGreaterThan(-1);
    // P8-42i7: no kind subtitle and no letter avatar in the row (the kind chips say it); the program cell
    // is the name alone, truncated by CSS, with the full name in its `title`.
    expect(cellsOf(r.get(A)!)).not.toContain('>hotel<');
    expect(cellsOf(r.get(A)!)).not.toContain('rounded-full bg-gray-100');
    expect(cellsOf(r.get(A)!)).toMatch(/<div data-cell="program" title="ZQ42I Harbour Hotels" class="hidden min-w-0 items-center gap-1\.5 font-medium text-gray-900 sm:col-start-1 sm:row-start-1 sm:flex"><svg [\s\S]*?<\/svg><span class="sr-only">Hotel<\/span><span class="min-w-0 truncate">ZQ42I Harbour Hotels<\/span><\/div>/);
    // P8-42i10: the kind icon (the chips' mapping), muted and aria-hidden, then the hidden kind word,
    // before the name: on every desktop group-first Program cell and every phone line-one name; a later
    // row of a group has no Program cell at all.
    const KIND_OF: Record<number, [string, string]> = { [A]: ['hotel', 'Hotel'], [B]: ['hotel', 'Hotel'], [C]: ['airline', 'Airline'], [D]: ['airline', 'Airline'], [E]: ['card_currency', 'Card points'], [F]: ['card_currency', 'Card points'] };
    for (const [id, row] of r) {
      const phone = row.match(/<div data-cell="phone-program"[^>]*>([\s\S]*?)<\/div>/)![1];
      expect(kindLead(phone), `phone ${id}`).toEqual({ kind: KIND_OF[id][0], hidden: true, word: KIND_OF[id][1], name: phoneProgram(row) });
      const desk = row.match(/<div data-cell="program"[^>]*>([\s\S]*?)<\/div>/);
      if ([A, C, F].includes(id)) expect(kindLead(desk![1]), `desktop ${id}`).toEqual({ kind: KIND_OF[id][0], hidden: true, word: KIND_OF[id][1], name: phoneProgram(row) });
      else expect(desk, `desktop ${id}`).toBeNull();
    }
    // The chips draw the same icons from the same mapping (P8-42i9 markup unchanged).
    expect(chip(all, 'hotel')!.inner).toMatch(/^<svg [^>]*lucide-hotel/);
    expect(phoneProgram(r.get(A)!)).toBe('ZQ42I Harbour Hotels');
    expect(row0Svg(r.get(A)!)).toBe(row0Svg(chip(all, 'hotel')!.inner));

    // (e) Exactly one row element per membership.
    expect(rowIds(all)).toEqual([A, B, C, D, F, E]);

    // (f) The Balance and Updated cells, with a zero reading printed as a reading.
    expect(textOf(cellsOf(r.get(A)!))).toContain('5 points');
    expect(textOf(cellsOf(r.get(E)!))).toContain('0 points');
    expect(textOf(cellsOf(r.get(E)!))).toContain('12 days ago');
    expect(textOf(cellsOf(r.get(F)!))).toContain('yesterday');
    // P8-42i2 D1: no source word in any row's cells (the desktop cells and the phone line two are the
    // same elements). The four rows with a reading carry all four sources: A email, B screenshot, E
    // typed, F import. The camera button's own label is the one legitimate `screenshot` in the cells.
    for (const [id, row] of r) {
      const cells = textOf(cellsOf(row)).replace('Update from screenshot', '');
      expect(cells, String(id)).not.toMatch(/\b(typed|email|screenshot|imported)\b/);
      const updated = row.match(/<div data-cell="updated"[^>]*>([\s\S]*?)<\/div>/)?.[1] ?? '';
      expect(updated, String(id)).not.toBe('');
      expect(textOf(updated), String(id)).not.toMatch(/·|typed|email|screenshot|imported/);
    }
    expect(textOf(cellsOf(r.get(F)!))).not.toContain('yesterday ·');
    // P8-42i2 D2: a long balance prints whole, on one line, and the Balance and Updated cells cannot
    // wrap or share a column (a string render cannot measure; the browser run in EVIDENCE.md does).
    expect(textOf(cellsOf(r.get(B)!))).toContain('1,234,567 points');
    expect(r.get(B)!).toMatch(/<div data-cell="balance" class="[^"]*\bwhitespace-nowrap\b/);
    expect(r.get(B)!).toMatch(/<div data-cell="updated" class="[^"]*(?<![:\w-])whitespace-nowrap\b/);
    expect(r.get(B)!).toMatch(/sm:grid-cols-\[minmax\(0,[0-9.]+fr\)_minmax\([0-9.]+rem,[0-9.]+fr\)_minmax\(9\.5rem,[^_]*\)_minmax\(7\.5rem,/);
    // P8-42i7 A1: Expires has the largest share of the grid (2.2fr against Program's 1.4fr and Tier's
    // 0.6fr), its text is `text-xs` from `sm` up, and the page container is `max-w-7xl`, so the longest
    // finding phrase fits on one line at a laptop width (measured in EVIDENCE.md).
    expect(r.get(B)!).toContain('sm:grid-cols-[minmax(0,1.4fr)_minmax(9.5rem,1.2fr)_minmax(9.5rem,0.9fr)_minmax(7.5rem,1fr)_minmax(0,0.6fr)_minmax(0,2.2fr)_2rem_2rem_2rem_2rem]');
    expect(r.get(A)!).toMatch(/<div class="[^"]*\bsm:col-start-6\b[^"]*\bsm:text-xs\b[^"]*"><span data-attention="expiry"/);
    expect(html0()).toMatch(/^<div class="p-4 sm:p-8 max-w-7xl mx-auto">/);
    expect(textOf(cellsOf(r.get(A)!))).toContain('ZQ42I Gold');
    expect(textOf(cellsOf(r.get(A)!))).toContain('ZQ42I Travel Card');
    expect(textOf(cellsOf(r.get(B)!))).toMatch(/ZQ42I Ben .*—/); // no tier, no card: dashes

    // (g) No expiry payload: every Expires cell a dash, no rule form; no transfers payload: no tag.
    const bare = render({ expiry: undefined, transfers: undefined });
    expect(bare).not.toContain('data-attention="expiry"');
    expect(bare).not.toContain('Save rule');
    expect(bare).not.toContain('data-attention="transfer"');
    expect(rowIds(bare)).toEqual([A, B, C, D, F, E]);

    // (h) The page: a server component that awaits `searchParams`, renders with no props, and hands the board both values.
    const page = read('app/travel/page.tsx');
    expect(page).not.toMatch(/^'use client'/);
    expect(page).toMatch(/export default async function TravelPage\(\{ searchParams \}: PageProps = \{\}\)/);
    expect(page).toMatch(/const params = \(await searchParams\) \?\? \{\};/);
    expect(page).toMatch(/tab=\{params\.tab\} filter=\{params\.filter\}/);
    expect(page).not.toMatch(/loadElite/);

    // (i) The title and the subtitle are unchanged.
    expect(all).toContain('>Nights &amp; Miles</h1>');
    expect(all).toContain('3 programs · 6 memberships');
    expect(render({ overview: overviewWith([], []) })).toContain('No memberships yet');
  });

  it('T42i-U4: each row\'s expansion holds its rarely needed parts, hidden while collapsed; one screenshot control per row; one Add control', async () => {
    const html = html0();
    const r = rows(html);
    for (const [id, row] of r) {
      // Collapsed: the toggle says so and the expansion is in the markup, hidden.
      expect(row, String(id)).toMatch(/<button type="button" aria-expanded="false" aria-controls="[^"]+" aria-label="Details"/);
      expect(row).toMatch(/<div id="[^"]+" hidden="">/);
      // One screenshot control, in the row's cells.
      expect(occurrences(row, 'Update from screenshot'), String(id)).toBe(1);
      expect(occurrences(cellsOf(row), 'Update from screenshot')).toBe(1);
      // The typed balance entry, the program edit panel and the rule form for the row's program.
      const more = expansionOf(row);
      for (const s of ['Enter a new balance', 'aria-label="Program kind"', 'aria-label="Default unit"', 'Names the import accepts', 'aria-label="Months without activity"', '>Save rule<', '>Clear rule<']) {
        expect(more, `${s} in ${id}`).toContain(s);
      }
    }
    expect(occurrences(html, 'Update from screenshot')).toBe(6);
    // The member number: editable, with the confirmed remove, in the opened row only where one is stored.
    expect(expansionOf(r.get(A)!)).toContain('••••0042');
    expect(expansionOf(r.get(A)!)).toContain('Remove number');
    expect(expansionOf(r.get(B)!)).not.toContain('Remove number');
    expect(expansionOf(r.get(B)!)).toContain('No number');
    // P8-42i5: the masked number and its one copy control are in the row's cells, visible without opening
    // it; the opened row has no copy control; a row with no number shows nothing; the full number is
    // never in the page.
    const COPY = 'aria-label="Copy the member number"';
    expect(cellsOf(r.get(A)!)).toMatch(/<span data-cell="number"[^>]*><span class="font-mono[^"]*">••••0042<\/span><button[^>]*aria-label="Copy the member number"/);
    expect(occurrences(cellsOf(r.get(A)!), COPY)).toBe(1);
    // P8-42i7 (superseding 42i5 A1): the number group is inside the Member cell, beside the name, at
    // every width; on the phone the Member cell, the tier and the age make line two, one line that never
    // wraps (`whitespace-nowrap overflow-hidden`), and an attention note is the only thing below it.
    const classOf = (html: string, re: RegExp) => (html.match(re)?.[1] ?? '').split(' ');
    const memberCell = cellsOf(r.get(A)!).match(/<div data-cell="member" class="([^"]*)">([\s\S]*?)<\/div><div/);
    expect(memberCell, 'the Member cell').not.toBeNull();
    expect(memberCell![1].split(' ')).toEqual(expect.arrayContaining(['flex', 'min-w-0', 'sm:col-start-2']));
    expect(memberCell![1]).not.toMatch(/\bshrink-/);
    expect(memberCell![2]).toMatch(/^<span class="[^"]*\btruncate\b[^"]*" title="ZQ42I Ana">ZQ42I Ana<\/span><span data-cell="number"/);
    const group = classOf(cellsOf(r.get(A)!), /<span data-cell="number" class="([^"]*)"/);
    expect(group).toContain('shrink-0');
    for (const c of group) expect(c, 'the number group takes no line of its own').not.toMatch(/^(basis-full|order-|block$)/);
    const lineTwo = cellsOf(r.get(A)!).match(/<div data-line="two" class="([^"]*)">([\s\S]*?)<\/div><\/div><div class="[^"]*sm:col-start-6/);
    expect(lineTwo, 'line two holds member, tier and age, and the note follows it').not.toBeNull();
    expect(lineTwo![1].split(' ')).toEqual(expect.arrayContaining(['whitespace-nowrap', 'overflow-hidden', 'sm:contents']));
    expect(lineTwo![2]).toContain('data-cell="member"');
    expect(lineTwo![2]).toContain('data-cell="updated"');
    expect(lineTwo![2]).toContain('>ZQ42I Gold<');
    expect(lineTwo![2]).not.toContain('data-attention="expiry"');
    // The tier gives way first: a zero basis that grows only into the room left, capped at its own width,
    // so it truncates before the Member cell (which keeps the default shrink) is touched.
    expect(classOf(cellsOf(r.get(A)!), /<div class="([^"]*\bsm:col-start-5\b[^"]*)"/)).toEqual(expect.arrayContaining(['truncate', 'flex-1', 'basis-0', 'max-w-fit', 'min-w-0']));
    // The copy control is an icon: no visible text, the label unchanged, a hidden live region for `Copied`.
    const copyButton = cellsOf(r.get(A)!).match(/<button type="button" aria-label="Copy the member number"[^>]*>([\s\S]*?)<\/button>/);
    expect(copyButton).not.toBeNull();
    expect(textOf(copyButton![1])).toBe('');
    expect(copyButton![1]).toContain('<span class="sr-only" aria-live="polite"></span>');
    expect(textOf(cellsOf(r.get(A)!))).not.toMatch(/\bCopy\b/);
    // One line per cell: the Expires phrase is truncated by CSS only (on the phone too, where the note is
    // the one possible third line), its full text in the DOM and in a `title`.
    expect(cellsOf(r.get(A)!)).toContain('<span data-attention="expiry" title="a certificate or credit expires in 3 days" class="block truncate text-amber-700">a certificate or credit expires in 3 days</span>');
    expect(cellsOf(r.get(F)!)).toMatch(/<span data-attention="transfer" title="Transfer past its usual delay" class="[^"]*\btruncate\b[^"]*">Transfer past its usual delay<\/span>/);
    for (const [id, row] of r) {
      expect(occurrences(expansionOf(row), COPY), `copy in ${id}'s expansion`).toBe(0);
      if (id === A) continue;
      expect(cellsOf(row), String(id)).not.toContain('data-cell="number"');
      expect(cellsOf(row), String(id)).not.toContain(COPY);
      expect(textOf(cellsOf(row)), String(id)).not.toContain('No number');
    }
    expect(occurrences(html, COPY)).toBe(1);
    expect(html).not.toContain(FULL_NUMBER_CANARY);
    expect(html).not.toContain('/member-number');
    // P8-42i3/P8-42i4: no Card column. Every row has exactly one card icon in its cells, beside the
    // camera: highlighted and named `Card: <name>` when a card is linked, muted and named `Link a card`
    // otherwise, and the two differ in more than hue (a filled, ringed background or none). Each icon
    // opens its own closed <dialog>, server-rendered (the gift surface script reads the fee-watch and earn
    // text from /travel). No row's opened part says anything about a card.
    const header = html.slice(html.indexOf('>Program</span>'), html.indexOf('data-membership-id'));
    expect(header).toContain('>Expires</span>');
    expect(header).not.toContain('>Card</span>');
    const iconsOf = (row: string) => [...cellsOf(row).matchAll(/<button type="button" aria-label="([^"]*)" aria-haspopup="dialog" title="[^"]*" data-card-state="([a-z]+)" class="([^"]*)"/g)]
      .map((x) => ({ label: x[1], state: x[2], cls: x[3].split(' ') }));
    const HIGHLIGHT = ['bg-blue-50', 'text-blue-700', 'ring-1', 'ring-blue-200'];
    const MUTED = ['text-gray-400'];
    for (const [id, row] of r) {
      const icons = iconsOf(row);
      expect(icons, String(id)).toHaveLength(1);
      const [icon] = icons;
      if (id === A) {
        expect(icon.label).toBe('Card: ZQ42I Travel Card');
        expect(icon.state).toBe('linked');
        expect(icon.cls).toEqual(expect.arrayContaining(HIGHLIGHT));
        expect(icon.cls).not.toContain('text-gray-400');
      } else {
        expect(icon.label, String(id)).toBe('Link a card');
        expect(icon.state, String(id)).toBe('unlinked');
        expect(icon.cls, String(id)).toEqual(expect.arrayContaining(MUTED));
        for (const c of ['bg-blue-50', 'ring-1', 'text-blue-700']) expect(icon.cls, `${c} on ${id}`).not.toContain(c);
      }
      // One closed dialog per row, in the row's cells.
      const dialogs = [...cellsOf(row).matchAll(/<dialog([^>]*)>([\s\S]*?)<\/dialog>/g)].filter((d) => d[1].includes('data-card-popup'));
      expect(dialogs, String(id)).toHaveLength(1);
      expect(dialogs[0][1], String(id)).not.toMatch(/\bopen\b/);
      expect(dialogs[0][2], String(id)).toContain('aria-label="Close"');
      if (id === A) {
        for (const s of ['ZQ42I Travel Card', 'ZQ42I Night Benefit', 'Annual fee posted 2026-01-05', 'No estimate for this unit', 'Unlink card', 'Set benefit']) expect(dialogs[0][2], s).toContain(s);
        expect(dialogs[0][2]).not.toContain('<select aria-label="Link a card"');
      } else {
        for (const s of ['<select aria-label="Link a card"', 'ZQ42I Spare Card', 'Set benefit', 'Set earn rates']) expect(dialogs[0][2], `${s} in ${id}`).toContain(s);
        expect(dialogs[0][2], String(id)).not.toContain('Unlink card');
      }
      // Nothing about a card in the opened row.
      for (const s of ['Link a card', '<select aria-label="Link a card"', 'Set benefit', 'Set earn rates', 'Unlink', 'ZQ42I Travel Card', 'ZQ42I Spare Card', '<dialog']) {
        expect(expansionOf(row), `${s} in ${id}'s expansion`).not.toContain(s);
      }
    }
    // Six card icons and dialogs, plus three certificate ones (A, B, F).
    expect(occurrences(html, 'aria-haspopup="dialog"')).toBe(9);
    expect(occurrences(html, '<dialog')).toBe(9);

    // P8-42i6: the certificate icon, only on a row with at least one UNUSED instrument, highlighted, named
    // `Certificates: N unused`, with a count badge only from two; its read-only dialog lists exactly that
    // membership's unused instruments, soonest expiry first and unknown last, with the server's finding
    // phrase under its own instrument only, and links to the Certificates tab.
    const certIcons = (row: string) => [...cellsOf(row).matchAll(/<button type="button" aria-label="(Certificates: \d+ unused)" aria-haspopup="dialog" title="[^"]*" data-certificates="(\d+)" class="([^"]*)">([\s\S]*?)<\/button>/g)];
    const certDialog = (row: string) => [...cellsOf(row).matchAll(/<dialog aria-label="Certificates: \d+ unused"[^>]*>([\s\S]*?)<\/dialog>/g)].map((x) => x[1]);
    const expected: Record<number, { n: number; ids: number[] } | null> = { [A]: { n: 3, ids: [8, 12, 10] }, [B]: { n: 1, ids: [9] }, [F]: { n: 1, ids: [13] }, [C]: null, [D]: null, [E]: null };
    for (const [id, row] of r) {
      const want = expected[id];
      const slot = (row.match(/<div data-cell="certificates" class="([^"]*)"/)?.[1] ?? '').split(' ');
      const phoneCols = row.match(/class="grid grid-cols-\[([^\]]*)\]/)?.[1];
      if (want === null) {
        expect(certIcons(row), String(id)).toHaveLength(0);
        expect(certDialog(row), String(id)).toHaveLength(0);
        expect(slot, String(id)).toEqual(expect.arrayContaining(['hidden', 'sm:block']));
        expect(phoneCols, String(id)).toBe('minmax(0,1fr)_auto_2rem_2rem_2rem');
        continue;
      }
      const icons = certIcons(row);
      expect(icons, String(id)).toHaveLength(1);
      expect(icons[0][1]).toBe(`Certificates: ${want.n} unused`);
      expect(icons[0][3].split(' ')).toEqual(expect.arrayContaining(['bg-blue-50', 'text-blue-700', 'ring-1', 'ring-blue-200']));
      const badge = icons[0][4].match(/<span aria-hidden="true" data-certificate-count="true"[^>]*>(\d+)<\/span>/);
      if (want.n >= 2) expect(badge?.[1], String(id)).toBe(String(want.n));
      else expect(badge, String(id)).toBeNull();
      expect(slot, String(id)).not.toContain('hidden');
      expect(phoneCols, String(id)).toBe('minmax(0,1fr)_auto_2rem_2rem_2rem_2rem');
      const dialogs = certDialog(row);
      expect(dialogs, String(id)).toHaveLength(1);
      const items = [...dialogs[0].matchAll(/<li data-instrument-id="(\d+)"[^>]*>([\s\S]*?)<\/li>/g)];
      expect(items.map((x) => Number(x[1])), String(id)).toEqual(want.ids);
      expect(dialogs[0]).toMatch(/<a [^>]*href="\/travel\?tab=certificates"[^>]*>View all certificates<\/a>/);
    }
    const aItems = new Map([...certDialog(r.get(A)!)[0].matchAll(/<li data-instrument-id="(\d+)"[^>]*>([\s\S]*?)<\/li>/g)].map((x) => [Number(x[1]), textOf(x[2])]));
    expect(aItems.get(8)).toBe('Travel credit · ZQ42I Spa Credit Expires 2026-06-13 a certificate or credit expires in 3 days');
    expect(aItems.get(12)).toBe('Travel credit · ZQ42I Dining Credit Expires 2026-07-01');
    expect(aItems.get(10)).toBe('Other · ZQ42I Lounge Pass Expiry unknown');
    expect(certDialog(r.get(A)!)[0]).toMatch(/class="text-xs text-amber-700">a certificate or credit expires in 3 days</);
    expect(certDialog(r.get(A)!)[0]).not.toContain('the annual certificate has not arrived');
    expect(textOf(certDialog(r.get(B)!)[0])).toContain('Free night · ZQ42I Old Night Expires 2025-01-01');
    expect(certDialog(r.get(B)!)[0]).not.toContain('amber');
    // A used instrument appears nowhere on Balances; no membership's dialog holds another's.
    expect(html).not.toContain('ZQ42I Spent Night');
    for (const other of ['ZQ42I Old Night', 'ZQ42I Companion Pass']) expect(certDialog(r.get(A)!)[0], other).not.toContain(other);
    expect(expansionOf(r.get(E)!)).toContain('From mail: ');
    expect(occurrences(html, 'From mail: ')).toBe(1);
    // The rule form is reachable from both rows of the two-member program, with its saved months.
    for (const id of [E, F]) expect(expansionOf(r.get(id)!), String(id)).toContain('18 months without activity');
    for (const id of [A, B, C, D]) expect(expansionOf(r.get(id)!), String(id)).toContain('No inactivity rule');
    expect(html).not.toContain('Expiry watch');
    // The finding's details stay reachable in the row's expansion.
    expect(expansionOf(r.get(A)!)).toContain('ZQ42I Spa Credit');
    expect(expansionOf(r.get(A)!)).toContain('Due 2026-06-13');
    expect(expansionOf(r.get(A)!)).toContain('Expected by 2026-05-01');
    expect(expansionOf(r.get(E)!)).toContain('Last activity 2024-07-10');
    // No expiry payload: no rule form anywhere.
    expect(render({ expiry: undefined })).not.toContain('Months without activity');

    // One Add control, collapsed: the four choices are behind it, not four buttons in a row.
    expect(occurrences(html, '>Add</button>')).toBe(1);
    expect(html).toMatch(/<button type="button" aria-expanded="false" aria-haspopup="menu"[^>]*>Add<\/button>/);
    for (const choice of ['role="menu"', 'role="menuitem"', '>Person<', '>Membership<', '>Certificate<', '+ Person']) expect(html, choice).not.toContain(choice);
    // The four forms keep their paths and body keys (command 10 counts the paths; the keys are read here).
    const add = read('components/LoyaltyAddPanel.tsx');
    expect(add).toContain("['/api/v1/loyalty/members', { displayName: text('displayName') }]");
    expect(add).toContain("['/api/v1/loyalty/programs', { name: text('name'), kind: text('kind'), defaultUnit: text('defaultUnit') }]");
    expect(add).toMatch(/\['\/api\/v1\/loyalty\/memberships', \{\s*memberId: Number\(text\('memberId'\)\), programId: Number\(text\('programId'\)\),\s*memberNumber: optional\('memberNumber'\), tier: optional\('tier'\),\s*\}\]/);
    expect(add).toMatch(/\['\/api\/v1\/loyalty\/instruments', \{\s*membershipId: Number\(text\('membershipId'\)\), kind: text\('kind'\), description: text\('description'\),\s*issuedOn: optional\('issuedOn'\), expiresOn: optional\('expiresOn'\),\s*\}\]/);
    expect(add).toContain("const TITLE: Record<Mode, string> = { member: 'Person', program: 'Program', membership: 'Membership', instrument: 'Certificate' };");

    // P8-42i8: the Balance cell is a button that opens an in-place editor. Its name says the balance (or
    // that there is none); the row keeps the read-only null-balance branch as the button's content.
    expect(cellsOf(r.get(A)!)).toMatch(/<div data-cell="balance"[^>]*><button type="button" aria-label="Edit balance: 5 points"[^>]*><span class="font-mono font-semibold[^"]*">5 points<\/span><\/button><\/div>/);
    expect(cellsOf(r.get(C)!)).toMatch(/<div data-cell="balance"[^>]*><button type="button" aria-label="Enter a balance"[^>]*><span class="font-mono text-gray-400">—<\/span><\/button><\/div>/);
    expect(occurrences(html, 'aria-label="Edit balance: ')).toBe(4);
    expect(occurrences(html, 'aria-label="Enter a balance"')).toBe(2);
    // The save: a typed reading for today, the membership's own unit, the text as typed; nothing for an
    // empty or unchanged value; the server's refusal handed back. A fake sender records every request.
    const sentLog: { method: string; path: string; body: unknown }[] = [];
    const sender = (ok: boolean) => async (method: 'POST', path: string, body: unknown) => {
      sentLog.push({ method, path, body });
      return ok ? { ok: true as const } : { ok: false as const, message: 'ZQ42I refused.' };
    };
    const base = { membershipId: A, original: '5', unit: 'points' as const, defaultUnit: 'points' as const, today: TODAY };
    expect(await saveInlineBalance(sender(true), { ...base, typed: ' 12 ' })).toEqual({ sent: true, error: null });
    expect(sentLog).toEqual([{ method: 'POST', path: `/api/v1/loyalty/memberships/${A}/observations`, body: { asOf: TODAY, balance: '12', unit: 'points', source: 'typed' } }]);
    for (const typed of ['', '   ', '5', ' 5 ']) expect(await saveInlineBalance(sender(true), { ...base, typed }), JSON.stringify(typed)).toEqual({ sent: false, error: null });
    expect(sentLog).toHaveLength(1);
    expect(await saveInlineBalance(sender(false), { ...base, typed: '1.5' })).toEqual({ sent: true, error: 'ZQ42I refused.' });
    expect(sentLog[1].body).toEqual({ asOf: TODAY, balance: '1.5', unit: 'points', source: 'typed' });
    // The membership's unit wins over the program default; the default only when there is none.
    expect(inlineBalanceRequest({ ...base, typed: '7', unit: 'miles', defaultUnit: 'points' })?.body.unit).toBe('miles');
    expect(inlineBalanceRequest({ ...base, typed: '7', original: null, unit: null, defaultUnit: 'nights' })?.body.unit).toBe('nights');
    // The field opens with the stored text, never the grouped display: a large balance saved unchanged
    // sends nothing, and a cash balance keeps its two decimals.
    expect(inlinePrefill('1234567')).toBe('1234567');
    expect(inlinePrefill('12.50')).toBe('12.50');
    expect(inlinePrefill(null)).toBe('');
    expect(inlineBalanceRequest({ ...base, original: '1234567', typed: inlinePrefill('1234567') })).toBeNull();
    // Only Enter saves: Escape and blur call `cancel`, which sends nothing.
    const inline = read('components/LoyaltyInlineBalance.tsx');
    expect(inline).toMatch(/if \(e\.key === 'Enter'\) \{ e\.preventDefault\(\); void save\(\); \}/);
    expect(inline).toMatch(/else if \(e\.key === 'Escape'\) \{ e\.preventDefault\(\); cancel\(\); \}/);
    expect(inline).toContain('onBlur={cancel}');
    const cancelBody = inline.slice(inline.indexOf('function cancel()'), inline.indexOf('async function save()'));
    expect(cancelBody).not.toMatch(/send|save|fetch/);
    expect(inline).toContain('await saveInlineBalance(send, { membershipId, typed, original: balance, unit, defaultUnit, today: localIsoDate() })');
    expect(inline).toContain('setTyped(inlinePrefill(balance))');
    // A refusal keeps the field open and gives it the focus back (disabling it while saving took it away).
    expect(inline).toContain('if (error !== null) { onError(error); refocus.current = true; return; }');
    expect(inline).toMatch(/if \(!refocus\.current \|\| saving\) return;\s*refocus\.current = false;\s*field\.current\?\.focus\(\);/);
  });
});

/** The default render: Balances, every payload, the fixed day. */
function html0(): string {
  return render();
}
