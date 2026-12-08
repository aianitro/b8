// P8-42f — the point transfer contract (U5) and the `Point transfers` section of /travel with its
// client file (U6), by static render, a stubbed `fetch` and source scans. No browser, no jsdom and no
// network here; what the page renders over real HTTP is the surface script's H21.
//
// U5 reads every contract export through a namespace import and asserts it is defined first, so an
// absent export is an assertion failure here, not a load error. U6 renders the real board and the
// real section with fabricated props, and reads the component and client files from disk.
//
// EVERYTHING IS FABRICATED: ZQ42F names, point amounts that are a repeated digit of two digits, fixed
// calendar dates (the section shows dates as given; nothing here reads a clock), and ids made up here.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { z } from 'zod';
import * as loyalty from '@b8/contracts/loyalty';
import type { LoyaltyOverview, LoyaltyTransfer, LoyaltyTransfers } from '@b8/contracts/loyalty';
import TravelBoard from '@/components/TravelBoard';
import LoyaltyTransfersSection from '@/components/LoyaltyTransfersSection';
import * as client from '@/lib/loyaltyTransferClient';

// The board's client components ask for a router; rendered to a string here, nothing navigates.
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {} }) }));

const WEB = fileURLToPath(new URL('../', import.meta.url));
const read = (f: string) => (existsSync(join(WEB, f)) ? readFileSync(join(WEB, f), 'utf8') : '');
const occurrences = (text: string, s: string) => text.split(s).length - 1;
const SECTION_FILE = 'components/LoyaltyTransfersSection.tsx';
const CLIENT_FILE = 'lib/loyaltyTransferClient.ts';
const HEADING = 'Point transfers';
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** A phrase as text of its own: JSX text or a string literal holding exactly it (surrounding space allowed). */
const standalone = (text: string, phrase: string) => (text.match(new RegExp(`[>'"\`]\\s*${escape(phrase)}\\s*[<'"\`]`, 'g')) ?? []).length;

const PHRASES = [
  'Departure seen, credit not seen yet', 'Credit seen, departure not seen', 'Arrived', 'Past its usual delay', 'Not placed on a membership',
  'Typed by you', 'From mail', 'Add a transfer', 'Place on this membership', 'Pair with this one', 'Dismiss', 'Remove',
  'Showing the newest transfers only.',
];

type Parser = { safeParse(v: unknown): { success: boolean } };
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

// ─── Fixtures ──────────────────────────────────────────────────────────────────────────────────

const side = (over: Record<string, unknown> = {}) => ({ programId: 1, membershipId: 10, amount: '44', date: '2026-03-10', source: 'email', ...over });
const departure = (over: Record<string, unknown> = {}): LoyaltyTransfer =>
  ({ id: 9, state: 'open', overdue: false, from: side(), to: null, partners: [], canRemove: false, ...over }) as LoyaltyTransfer;
const credit = (over: Record<string, unknown> = {}): LoyaltyTransfer =>
  ({ id: 7, state: 'open', overdue: false, from: null, to: side({ programId: 2, membershipId: 20, amount: '22', date: '2026-03-09' }), partners: [], canRemove: false, ...over }) as LoyaltyTransfer;
const complete = (over: Record<string, unknown> = {}): LoyaltyTransfer =>
  ({
    id: 5, state: 'complete', overdue: false, from: side({ source: 'typed', date: '2026-02-01' }),
    to: side({ programId: 2, membershipId: 20, amount: '11', date: '2026-02-03' }), partners: [], canRemove: false, ...over,
  }) as LoyaltyTransfer;

const CANARY = 'ZQ42F-UNRELATED-CANARY';
const membership = (id: number, memberId: number, programId: number, name: string) => ({
  id, memberId, memberDisplayName: name, programId, memberNumberMasked: null, tier: CANARY, balance: null, unit: null,
  asOf: null, source: null, cardAccountId: null, cardAccountName: null, benefit: null, feeWatch: null, earn: null, earnEstimate: null, earnComparison: null,
});
const card = (programId: number, name: string, kind: string, memberships: unknown[]) => ({ programId, programName: name, programKind: kind, memberships });
const PROGRAMS = [
  { id: 1, name: 'ZQ42F Bank Points', kind: 'card_currency', defaultUnit: 'points', aliases: [CANARY] },
  { id: 2, name: 'ZQ42F Air', kind: 'airline', defaultUnit: 'miles', aliases: [] },
  { id: 3, name: 'ZQ42F Hotels', kind: 'hotel', defaultUnit: 'points', aliases: [] },
];
const overviewWith = (cards: unknown[]) => ({
  members: [{ id: 5, displayName: 'ZQ42F Ana', userId: null }, { id: 6, displayName: 'ZQ42F Ben', userId: null }],
  programs: PROGRAMS,
  cards,
  instruments: [],
  cardAccounts: [],
  inbox: {
    configured: false, problem: 'unset', missing: [], retentionDays: 30, silenceDays: 45, lastCheck: null,
    senderDomains: [], coverage: [], forwarding: [], unknownSenders: [], unknownSenderTotal: 0, unattributed: 0,
  },
  inboxRead: { readable: false, lastRead: null, waiting: 0, failed: 0, needsAttentionTotal: 0, needsAttention: [], coverage: [], fromMail: [], screenshotDue: [] },
}) as unknown as LoyaltyOverview;
/** Ana holds the bank and the airline (a typeable pair); Ben holds the airline and a second bank membership. */
const OVERVIEW = overviewWith([
  card(1, 'ZQ42F Bank Points', 'card_currency', [membership(10, 5, 1, 'ZQ42F Ana'), membership(11, 6, 1, 'ZQ42F Ben')]),
  card(2, 'ZQ42F Air', 'airline', [membership(20, 5, 2, 'ZQ42F Ana'), membership(21, 6, 2, 'ZQ42F Ben')]),
]);
/** Nobody holds two programs that can transfer: Ana the bank, Ben the airline, and a car program. */
const SINGLES = overviewWith([
  card(1, 'ZQ42F Bank Points', 'card_currency', [membership(10, 5, 1, 'ZQ42F Ana')]),
  card(2, 'ZQ42F Air', 'airline', [membership(20, 6, 2, 'ZQ42F Ben')]),
  card(4, 'ZQ42F Cars', 'car', [membership(40, 5, 4, 'ZQ42F Ana')]),
]);

const payload = (transfers: LoyaltyTransfer[], hasMore = false): LoyaltyTransfers => ({ transfers, hasMore });
const board = (overview: LoyaltyOverview, transfers?: LoyaltyTransfers) =>
  renderToStaticMarkup(createElement(TravelBoard, { overview, tab: 'trips', ...(transfers ? { transfers } : {}) }));
const section = (transfers: LoyaltyTransfers, overview = OVERVIEW) => renderToStaticMarkup(createElement(LoyaltyTransfersSection, { transfers, overview }));
/** The text of the select that follows `Not placed on a membership`, as its option labels. */
const placeOptions = (html: string) => {
  const at = html.indexOf('Not placed on a membership');
  const sel = html.slice(html.indexOf('<select', at), html.indexOf('</select>', at));
  return [...sel.matchAll(/<option value="(\d+)">([^<]*)<\/option>/g)].map((m) => m[2]);
};

afterEach(() => { vi.unstubAllGlobals(); });

describe('point transfers on /travel (P8-42f)', () => {
  it('T42f-U5: the strict schemas accept an open and a complete entry and refuse every malformed one; requests, result and envelope; constants', () => {
    for (const name of ['LOYALTY_TRANSFER_KINDS', 'LOYALTY_TRANSFERS_MAX', 'LOYALTY_TRANSFER_PARTNERS_MAX', 'LOYALTY_TRANSFER_RATIO_MAX', 'LOYALTY_TRANSFER_PAIR_WINDOW_DAYS',
      'LOYALTY_TRANSFER_PAIR_EARLY_DAYS', 'LOYALTY_TRANSFER_USUAL_DELAY_DAYS', 'LOYALTY_TRANSFER_DATE_BACK_DAYS', 'LOYALTY_TRANSFER_TYPED_MATCH_DAYS',
      'LOYALTY_TRANSFER_AMOUNT_DIGITS_MAX']) {
      expect((loyalty as Record<string, unknown>)[name], `${name} is exported`).toBeDefined();
    }
    expect([loyalty.LOYALTY_TRANSFERS_MAX, loyalty.LOYALTY_TRANSFER_PARTNERS_MAX, loyalty.LOYALTY_TRANSFER_RATIO_MAX, loyalty.LOYALTY_TRANSFER_PAIR_WINDOW_DAYS,
      loyalty.LOYALTY_TRANSFER_PAIR_EARLY_DAYS, loyalty.LOYALTY_TRANSFER_USUAL_DELAY_DAYS, loyalty.LOYALTY_TRANSFER_DATE_BACK_DAYS,
      loyalty.LOYALTY_TRANSFER_TYPED_MATCH_DAYS, loyalty.LOYALTY_TRANSFER_AMOUNT_DIGITS_MAX]).toEqual([50, 5, 4, 30, 1, 10, 60, 3, 9]);
    expect(loyalty.LOYALTY_TRANSFER_KINDS).toEqual(['transfer_out', 'transfer_in', 'none']);
    expect((loyalty.LoyaltyErrorCodeSchema as unknown as { options: string[] }).options).toHaveLength(12);

    // One entry.
    const E = 'LoyaltyTransferSchema';
    accepts(E, departure());
    accepts(E, credit());
    accepts(E, complete());
    accepts(E, departure({ overdue: true, from: side({ membershipId: null }) }));
    refuses(E, departure({ to: side({ programId: 2 }) }), 'open with two sides');
    refuses(E, departure({ from: null }), 'open with no side');
    refuses(E, complete({ to: null }), 'complete with one side');
    refuses(E, complete({ overdue: true }), 'complete and overdue');
    refuses(E, complete({ partners: [3] }), 'complete with partners');
    refuses(E, departure({ partners: [3, 3] }), 'duplicated partners');
    refuses(E, departure({ partners: [1, 2, 3, 4, 6, 7] }), 'six partners');
    refuses(E, departure({ partners: [9] }), 'itself as a partner');
    refuses(E, departure({ canRemove: true }), 'canRemove with a mail side');
    refuses(E, departure({ from: side({ source: 'typed' }) }), 'canRemove false with only typed sides');
    for (const amount of [44, '0', '-44', '4.4', '1'.repeat(10), '044', '']) refuses(E, departure({ from: side({ amount }) }), `amount ${JSON.stringify(amount)}`);
    for (const date of ['2026-02-30', '03-10', '']) refuses(E, departure({ from: side({ date }) }), `date ${date}`);
    refuses(E, departure({ from: side({ source: 'screenshot' }) }), 'another source');
    refuses(E, departure({ extra: 1 }), 'an extra key');
    for (const key of ['memberNumber', 'reference', 'evidenceKey', 'counterpart', 'name', 'displayName']) {
      refuses(E, departure({ [key]: 'x' }), `entry key ${key}`);
      refuses(E, departure({ from: side({ [key]: 'x' }) }), `side key ${key}`);
    }
    const NEW = ['LoyaltyTransferSideSchema', 'LoyaltyTransferSchema', 'LoyaltyTransfersSchema', 'LoyaltyTransferCreateRequestSchema',
      'LoyaltyTransferActionRequestSchema', 'LoyaltyTransferResultSchema', 'LoyaltyTransferResponseSchema'];
    for (const name of NEW) {
      const keys = keysOf((loyalty as Record<string, unknown>)[name] as z.ZodType);
      for (const key of ['memberNumber', 'reference', 'evidenceKey', 'counterpart', 'name', 'displayName']) expect(keys, name).not.toContain(key);
    }

    // The list.
    const L = 'LoyaltyTransfersSchema';
    const fifty = Array.from({ length: 50 }, (_, k) => departure({ id: 100 - k }));
    accepts(L, payload(fifty, true));
    accepts(L, payload(fifty, false));
    accepts(L, payload([]));
    refuses(L, payload([...fifty, departure({ id: 1 })], true), 'fifty-one');
    refuses(L, payload([complete(), departure()]), 'open after complete');
    refuses(L, payload([departure()], true), 'hasMore with fewer than fifty');
    accepts(L, payload([departure({ partners: [7] }), credit({ partners: [9] }), complete()]));

    // The create request.
    const C = 'LoyaltyTransferCreateRequestSchema';
    const base = { fromMembershipId: 10, toMembershipId: 20, amountOut: '44', initiatedOn: '2026-03-10' };
    accepts(C, base);
    accepts(C, { ...base, amountIn: '44', completedOn: '2026-03-12' });
    refuses(C, { ...base, amountIn: '44' }, 'amountIn alone');
    refuses(C, { ...base, completedOn: '2026-03-12' }, 'completedOn alone');
    for (const amountOut of [44, 'forty', '4,4', '0']) refuses(C, { ...base, amountOut }, `amountOut ${JSON.stringify(amountOut)}`);
    for (const fromMembershipId of [0, 1.5, '10', -1]) refuses(C, { ...base, fromMembershipId }, `id ${JSON.stringify(fromMembershipId)}`);
    refuses(C, { ...base, source: 'typed' }, 'an extra key');

    // The action request.
    const A = 'LoyaltyTransferActionRequestSchema';
    accepts(A, { action: 'place', side: 'from', membershipId: 10 });
    accepts(A, { action: 'place', side: 'to', membershipId: 10 });
    accepts(A, { action: 'pair', partnerId: 7 });
    accepts(A, { action: 'dismiss' });
    accepts(A, { action: 'remove' });
    refuses(A, { action: 'split' });
    refuses(A, { action: 'place', membershipId: 10 }, 'place without a side');
    refuses(A, { action: 'place', side: 'both', membershipId: 10 }, 'place with another side');
    refuses(A, { action: 'place', side: 'from' }, 'place without a membership');
    refuses(A, { action: 'pair' }, 'pair without a partner');
    refuses(A, { action: 'pair', partnerId: '7' }, 'pair with a string id');
    refuses(A, { action: 'dismiss', partnerId: 7 }, 'dismiss with another key');
    refuses(A, { action: 'remove', membershipId: 10 }, 'remove with another key');

    // The result and the envelope.
    accepts('LoyaltyTransferResultSchema', { transfer: departure() });
    accepts('LoyaltyTransferResultSchema', { transfer: null });
    accepts('LoyaltyTransferResponseSchema', { success: true, data: { transfer: null } });
    accepts('LoyaltyTransferResponseSchema', { success: false, error: { code: 'INVALID_INPUT', message: 'That change cannot be made to this transfer.' } });
    refuses('LoyaltyTransferResponseSchema', { success: true });

    // The pinned payloads still refuse a transfers key.
    for (const name of ['LoyaltyOverviewSchema', 'LoyaltyBookingsSchema', 'LoyaltyFlightsSchema', 'LoyaltyRedemptionsSchema', 'LoyaltyMembershipSchema']) {
      expect(keysOf((loyalty as Record<string, unknown>)[name] as z.ZodType), name).not.toContain('transfers');
    }
  });

  it('T42f-U6: the section shows each state with fixed phrases, amounts as stored and controls by state; the client sends only to its two routes', async () => {
    // Shown only with a transfer, or with a typeable pair of memberships.
    expect(board(SINGLES, payload([]))).not.toContain(HEADING);
    for (const p of PHRASES) expect(board(SINGLES, payload([])), p).not.toContain(p);
    expect(board(OVERVIEW)).not.toContain(HEADING);
    const empty = board(OVERVIEW, payload([]));
    expect(occurrences(empty, `>${HEADING}</h2>`)).toBe(1);
    expect(empty).toContain('Add a transfer');
    const withOne = board(SINGLES, payload([departure()]));
    expect(occurrences(withOne, `>${HEADING}</h2>`)).toBe(1);
    expect(withOne).not.toContain('Add a transfer');

    // A departure only.
    const out = section(payload([departure()]));
    expect(out).toContain('Departure seen, credit not seen yet');
    expect(out).toContain('Dismiss');
    expect(out).toContain('From mail');
    expect(out).toContain('ZQ42F Bank Points');
    expect(out).toContain('>44<');
    for (const absent of ['Arrived', 'Credit seen, departure not seen', 'Past its usual delay', 'Remove', 'Pair with this one', 'Not placed on a membership']) expect(out, absent).not.toContain(absent);
    // A credit only.
    const inn = section(payload([credit()]));
    expect(inn).toContain('Credit seen, departure not seen');
    expect(inn).not.toContain('Departure seen, credit not seen yet');
    // A complete transfer: both amounts and dates, Arrived, no open phrase and no controls.
    const done = section(payload([complete()]));
    for (const t of ['>44<', '>11<', '2026-02-01', '2026-02-03', 'Arrived', 'Typed by you', 'From mail']) expect(done, t).toContain(t);
    for (const t of ['Departure seen, credit not seen yet', 'Credit seen, departure not seen', 'Dismiss', 'Remove', 'Pair with this one', 'Past its usual delay']) expect(done, t).not.toContain(t);
    // Overdue only when flagged.
    expect(section(payload([departure({ overdue: true })]))).toContain('Past its usual delay');
    // An unplaced side: the place control, offering only memberships of that side's program.
    const unplaced = section(payload([credit({ to: side({ programId: 2, membershipId: null, amount: '22' }) })]));
    expect(unplaced).toContain('Not placed on a membership');
    expect(unplaced).toContain('Place on this membership');
    expect(placeOptions(unplaced)).toEqual(['ZQ42F Air · ZQ42F Ana', 'ZQ42F Air · ZQ42F Ben']);
    // One pair control per partner; Remove only with canRemove.
    const paired = section(payload([departure({ partners: [7, 6] }), credit({ partners: [9] }), credit({ id: 6, partners: [9] })]));
    expect(occurrences(paired, 'Pair with this one')).toBe(4);
    expect(occurrences(section(payload([departure({ from: side({ source: 'typed' }), canRemove: true })])), '>Remove<')).toBe(1);
    expect(occurrences(section(payload([departure({ from: side({ source: 'typed' }), canRemove: true })])), 'Typed by you')).toBe(1);
    // The cap line exactly once with hasMore, never without; no canary, no dollar sign, no zero placeholder.
    const fifty = Array.from({ length: 50 }, (_, k) => departure({ id: 100 - k }));
    expect(occurrences(section(payload(fifty, true)), 'Showing the newest transfers only.')).toBe(1);
    expect(section(payload(fifty, false))).not.toContain('Showing the newest transfers only.');
    // The canary sits in a program alias and a membership tier, which the board's program cards show
    // and this section must not: the section is rendered on its own for this check.
    const all = section(payload([departure({ partners: [7] }), credit({ partners: [9] }), complete()]));
    expect(all).not.toContain(CANARY);
    expect(all).not.toMatch(/\$\s*(44|22|11)\b/);
    expect(section(payload([departure()]))).not.toMatch(/>0</);

    // Source scans.
    const src = read(SECTION_FILE);
    expect(src).not.toBe('');
    expect(standalone(src, HEADING)).toBe(1);
    expect(occurrences(src, HEADING)).toBe(1);
    const elsewhere = readdirSync(join(WEB, 'components')).filter((f) => /\.tsx?$/.test(f) && `components/${f}` !== SECTION_FILE)
      .filter((f) => read(`components/${f}`).includes(HEADING));
    expect(elsewhere).toEqual([]);
    for (const p of PHRASES) expect(standalone(src, p), p).toBe(1);
    expect(src).not.toMatch(/member_number|process\.env|innerHTML|\.length\}|fetch|Not mine|Ignore|(total|count|miles|credits)\s*[:=]/);
    expect(src).not.toMatch(/toFixed|parseFloat|Math\.round|toLocaleString|Intl\./);
    // The inbox panel is untouched: its pinned phrases are still written once, outside its comments.
    const panel = read('components/LoyaltyInboxReadPanel.tsx').split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join('\n');
    for (const p of ['Read stored mail now', 'Try failed mail again', 'Nothing needs attention']) expect(occurrences(panel, p), p).toBe(1);

    // The client: two routes, JSON bodies equal to the request schemas, the id the only interpolation.
    const csrc = read(CLIENT_FILE);
    expect(csrc.match(/\$\{/g)).toEqual(['${', '${']);
    expect(csrc).toContain('`${TRANSFERS_PATH}/${id}`');
    expect(csrc).not.toMatch(/member_number|process\.env|innerHTML|console\./);
    const sent: { url: string; init: RequestInit }[] = [];
    let reply: () => Promise<Response> = async () => Response.json({ success: true, data: { transfer: null } });
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => { sent.push({ url, init }); return reply(); }));
    const create = { fromMembershipId: 10, toMembershipId: 20, amountOut: '44', initiatedOn: '2026-03-10' };
    expect(await client.createTransfer(create)).toEqual({ ok: true });
    expect(await client.actOnTransfer(7, { action: 'pair', partnerId: 9 })).toEqual({ ok: true });
    expect(await client.actOnTransfer(7, { action: 'place', side: 'to', membershipId: 20 })).toEqual({ ok: true });
    expect(sent.map((s) => s.url)).toEqual(['/api/v1/loyalty/transfers', '/api/v1/loyalty/transfers/7', '/api/v1/loyalty/transfers/7']);
    expect(sent.every((s) => s.init.method === 'POST')).toBe(true);
    expect(JSON.parse(String(sent[0].init.body))).toEqual(create);
    accepts('LoyaltyTransferCreateRequestSchema', JSON.parse(String(sent[0].init.body)));
    accepts('LoyaltyTransferActionRequestSchema', JSON.parse(String(sent[1].init.body)));
    accepts('LoyaltyTransferActionRequestSchema', JSON.parse(String(sent[2].init.body)));
    // A refusal is the server's sentence; anything else a fixed one; never a throw.
    reply = async () => Response.json({ success: false, error: { code: 'INVALID_INPUT', message: 'That change cannot be made to this transfer.' } }, { status: 400 });
    expect(await client.actOnTransfer(7, { action: 'dismiss' })).toEqual({ ok: false, message: 'That change cannot be made to this transfer.' });
    reply = async () => new Response('not json', { status: 500 });
    expect(await client.actOnTransfer(7, { action: 'remove' })).toEqual({ ok: false, message: 'That did not work. Try again.' });
    reply = async () => { throw new Error('zq42f offline'); };
    expect(await client.createTransfer(create)).toEqual({ ok: false, message: 'The server could not be reached. Try again.' });
  });
});
