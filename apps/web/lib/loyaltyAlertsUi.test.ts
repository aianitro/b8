// P8-42g — the expiry alert contract (T42g-U3) and the `Expiry watch` section, the dashboard card,
// the client file and the page wiring (T42g-U4), by static render, a stubbed `fetch` and source scans.
// No browser, no jsdom and no network here; what the page renders over real HTTP is the surface
// script's H22.
//
// Every contract export is read through a namespace import and asserted defined first, so an absent
// export is an assertion failure here, not a load error.
//
// EVERYTHING IS FABRICATED: ZQ42G names, fixed calendar dates (the section shows dates as given;
// nothing here reads a clock), and ids made up here.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { z } from 'zod';
import * as loyalty from '@b8/contracts/loyalty';
import type { LoyaltyExpiry, LoyaltyFinding, LoyaltyOverview } from '@b8/contracts/loyalty';
import TravelBoard from '@/components/TravelBoard';
// P8-42i: the expiry section component is gone; the Balances table renders each finding on its row.
import LoyaltyFindingsCard from '@/components/LoyaltyFindingsCard';
import * as client from '@/lib/loyaltyAlertClient';

// The board's client components ask for a router; rendered to a string here, nothing navigates.
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {} }) }));

const WEB = fileURLToPath(new URL('../', import.meta.url));
const read = (f: string) => (existsSync(join(WEB, f)) ? readFileSync(join(WEB, f), 'utf8') : '');
const occurrences = (text: string, s: string) => text.split(s).length - 1;
// P8-42i12: the rule form (`LoyaltyInactivityRule.tsx`) went with the row's expandable section; the
// route and its client stay, and no component draws the form.
const SECTION_FILE = 'components/LoyaltyInactivityRule.tsx';
const CARD_FILE = 'components/LoyaltyFindingsCard.tsx';
const CLIENT_FILE = 'lib/loyaltyAlertClient.ts';

// The rule form's words, now drawn nowhere on the page (P8-42i12).
const PHRASES = ['Months without activity', 'No inactivity rule', 'Save rule', 'Clear rule'];
const FORBIDDEN_SECTION = ['member_number', 'process.env', 'innerHTML', '.length}', 'Needs attention', 'Not mine', 'Ignore', 'fetch', 'balance', 'toFixed', 'toLocale', 'Intl'];
const FORBIDDEN_CARD = ['member_number', 'process.env', 'innerHTML', 'fetch', 'Needs attention'];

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

const CANARY = 'ZQ42G-DESCRIPTION-CANARY';
const INSTRUMENT: LoyaltyFinding = {
  kind: 'instrument_expiry', programId: 3, membershipId: 30, instrumentId: 7, daysLeft: 1, dueOn: '2026-05-02', lastActivityOn: null, description: CANARY,
};
const LAPSE: LoyaltyFinding = {
  kind: 'inactivity', programId: 2, membershipId: 20, instrumentId: null, daysLeft: 30, dueOn: '2026-06-01', lastActivityOn: '2024-12-01', description: null,
};
const MISSING: LoyaltyFinding = {
  kind: 'certificate_missing', programId: 1, membershipId: 10, instrumentId: null, daysLeft: null, dueOn: '2026-01-15', lastActivityOn: null, description: null,
};

const membership = (id: number, memberId: number, programId: number, name: string) => ({
  id, memberId, memberDisplayName: name, programId, memberNumberMasked: null, tier: null, balance: null, unit: null,
  asOf: null, source: null, cardAccountId: null, cardAccountName: null, benefit: null, feeWatch: null, earn: null, earnEstimate: null, earnComparison: null,
});
const card = (programId: number, name: string, kind: string, memberships: unknown[]) => ({ programId, programName: name, programKind: kind, memberships });
const PROGRAMS = [
  { id: 1, name: 'ZQ42G Bank Points', kind: 'card_currency', defaultUnit: 'points', aliases: [] },
  { id: 2, name: 'ZQ42G Air', kind: 'airline', defaultUnit: 'miles', aliases: [] },
  { id: 3, name: 'ZQ42G Hotels', kind: 'hotel', defaultUnit: 'points', aliases: [] },
  { id: 4, name: 'ZQ42G Unheld', kind: 'other', defaultUnit: 'points', aliases: [] },
];
const OVERVIEW = {
  members: [{ id: 5, displayName: 'ZQ42G Ana', userId: null }, { id: 6, displayName: 'ZQ42G Ben', userId: null }],
  programs: PROGRAMS,
  cards: [
    card(1, 'ZQ42G Bank Points', 'card_currency', [membership(10, 5, 1, 'ZQ42G Ana')]),
    card(2, 'ZQ42G Air', 'airline', [membership(20, 6, 2, 'ZQ42G Ben')]),
    card(3, 'ZQ42G Hotels', 'hotel', [membership(30, 5, 3, 'ZQ42G Ana')]),
  ],
  instruments: [],
  cardAccounts: [],
  inbox: {
    configured: false, problem: 'unset', missing: [], retentionDays: 30, silenceDays: 45, lastCheck: null,
    senderDomains: [], coverage: [], forwarding: [], unknownSenders: [], unknownSenderTotal: 0, unattributed: 0,
  },
  inboxRead: { readable: false, lastRead: null, waiting: 0, failed: 0, needsAttentionTotal: 0, needsAttention: [], coverage: [], fromMail: [], screenshotDue: [] },
} as unknown as LoyaltyOverview;

const EMPTY: LoyaltyExpiry = { findings: [], hasMore: false, rules: [] };
const board = (expiry?: LoyaltyExpiry) => renderToStaticMarkup(createElement(TravelBoard, { overview: OVERVIEW, today: '2026-05-01', ...(expiry ? { expiry } : {}) }));
/** One membership row's markup: from its row element up to the next row (or the end). */
const rowOf = (html: string, id: number) => { const at = html.indexOf(`data-membership-id="${id}"`); const next = html.indexOf('data-membership-id=', at + 1); return at < 0 ? '' : html.slice(at, next < 0 ? undefined : next); };
const cardHtml = (findings: LoyaltyFinding[], overview: LoyaltyOverview | null = OVERVIEW) =>
  renderToStaticMarkup(createElement(LoyaltyFindingsCard, { findings, overview }));
/** A full list of fifty findings, ids made up. */
const fifty = Array.from({ length: 50 }, (_, i) => ({ ...INSTRUMENT, instrumentId: i + 1 }));

afterEach(() => { vi.unstubAllGlobals(); });

describe('P8-42g contract, section, card, client and wiring', () => {
  it('T42g-U3: the finding, expiry, rule request and envelope schemas, the constants, and the unchanged neighbours', () => {
    // Constants.
    expect(loyalty.LOYALTY_FINDING_KINDS).toEqual(['instrument_expiry', 'inactivity', 'certificate_missing']);
    expect(loyalty.LOYALTY_FINDING_WINDOW_DAYS).toBe(60);
    expect(loyalty.LOYALTY_FINDING_LEAD_DAYS).toEqual([30, 7]);
    expect(loyalty.LOYALTY_FINDINGS_MAX).toBe(50);
    expect(loyalty.LOYALTY_INACTIVITY_MONTHS_MAX).toBe(120);

    // One finding of each kind, and every refinement.
    const F = 'LoyaltyFindingSchema';
    for (const f of [INSTRUMENT, LAPSE, MISSING]) accepts(F, f);
    accepts(F, { ...INSTRUMENT, daysLeft: 0 });
    accepts(F, { ...INSTRUMENT, daysLeft: 60 });
    refuses(F, { ...INSTRUMENT, instrumentId: null }, 'an instrument finding with no instrument');
    refuses(F, { ...INSTRUMENT, description: null }, 'an instrument finding with no description');
    refuses(F, { ...LAPSE, lastActivityOn: null }, 'a lapse with no activity date');
    refuses(F, { ...LAPSE, daysLeft: null }, 'a dated kind with no day count');
    refuses(F, { ...INSTRUMENT, daysLeft: null }, 'an instrument with no day count');
    refuses(F, { ...MISSING, daysLeft: 3 }, 'a missing certificate with a count');
    refuses(F, { ...INSTRUMENT, daysLeft: -1 }, 'a negative count');
    refuses(F, { ...INSTRUMENT, daysLeft: 61 }, 'a count past the window');
    refuses(F, { ...INSTRUMENT, dueOn: '2026-02-30' }, 'a bad date');
    refuses(F, { ...INSTRUMENT, kind: 'lapse' }, 'a kind outside the three');
    refuses(F, { ...INSTRUMENT, extra: 1 }, 'an extra key');
    for (const k of ['memberNumber', 'balance', 'amount', 'reference', 'evidenceKey', 'name', 'displayName']) {
      refuses(F, { ...INSTRUMENT, [k]: 'ZQ42G' }, `a key named ${k}`);
    }
    const NEW = ['LoyaltyFindingSchema', 'LoyaltyInactivityRuleSchema', 'LoyaltyExpirySchema', 'LoyaltyInactivityRuleRequestSchema',
      'LoyaltyInactivityRuleResultSchema', 'LoyaltyInactivityRuleResponseSchema'];
    for (const n of NEW) {
      schema(n);
      const keys = keysOf((loyalty as unknown as Record<string, z.ZodType>)[n]);
      for (const k of ['memberNumber', 'balance', 'amount', 'reference', 'evidenceKey', 'name', 'displayName']) expect(keys, `${n} has ${k}`).not.toContain(k);
    }

    // The payload.
    const E = 'LoyaltyExpirySchema';
    accepts(E, EMPTY);
    accepts(E, { findings: fifty, hasMore: true, rules: [] }, 'a full list with more');
    accepts(E, { findings: fifty, hasMore: false, rules: [{ programId: 1, months: 24 }, { programId: 2, months: 18 }] }, 'a full list');
    refuses(E, { findings: [...fifty, INSTRUMENT], hasMore: true, rules: [] }, 'fifty-one findings');
    refuses(E, { findings: [INSTRUMENT], hasMore: true, rules: [] }, 'more with a short list');
    refuses(E, { findings: [], hasMore: false, rules: [{ programId: 1, months: 24 }, { programId: 1, months: 12 }] }, 'two rules for one program');

    // The rule request.
    const R = 'LoyaltyInactivityRuleRequestSchema';
    accepts(R, { months: 1 });
    accepts(R, { months: 120 });
    accepts(R, { months: null });
    for (const bad of [{ months: 0 }, { months: 121 }, { months: 1.5 }, { months: '24' }, {}, { months: 24, unit: 'months' }]) refuses(R, bad);

    // The envelope.
    const V = 'LoyaltyInactivityRuleResponseSchema';
    accepts(V, { success: true, data: { rule: { programId: 1, months: 24 } } });
    accepts(V, { success: true, data: { rule: { programId: 1, months: null } } });
    accepts(V, { success: false, error: { code: 'NOT_FOUND', message: 'No such record.' } });
    refuses(V, { success: true });
    expect(keysOf(loyalty.LoyaltyInactivityRuleResponseSchema)).not.toContain('memberNumber');

    // Unchanged neighbours.
    expect((loyalty.LoyaltyErrorCodeSchema as unknown as { options: string[] }).options).toHaveLength(13);
    for (const n of ['LoyaltyOverviewSchema', 'LoyaltyBookingsSchema', 'LoyaltyFlightsSchema', 'LoyaltyRedemptionsSchema', 'LoyaltyTransfersSchema', 'LoyaltyMembershipSchema']) {
      const keys = keysOf((loyalty as unknown as Record<string, z.ZodType>)[n]);
      expect(keys, n).not.toContain('expiry');
      expect(keys, n).not.toContain('findings');
    }
  });

  it('T42g-U4: each finding on its own row, no rule form on the page, the card, the client and the wiring', async () => {
    // P8-42i: no section any more. With no finding: no phrase, no expiry mark, no heading. P8-42i12: the rule
    // form went with the row's expandable section, so it is drawn nowhere, with or without the payload.
    const empty = board(EMPTY);
    for (const gone of ['Expiry watch', 'Nothing is close to expiring', 'Inactivity rules', 'expires ', 'lapses', 'has not arrived']) expect(empty, gone).not.toContain(gone);
    expect(empty).not.toContain('data-attention="expiry"');
    expect(empty).not.toContain('Showing the soonest findings only.');
    for (const p of PHRASES) expect(empty, p).not.toContain(p);
    expect(board()).not.toContain('Save rule');
    expect(board()).not.toContain('data-attention="expiry"');

    // Findings: each phrase for its kind on its own membership's row. The details the section showed (an
    // instrument's description, the due date, the last activity) went with it (P8-42i12).
    const html = board({ findings: [INSTRUMENT, LAPSE, MISSING], hasMore: false, rules: [{ programId: 2, months: 24 }] });
    expect(occurrences(html, 'data-attention="expiry"')).toBe(3);
    expect(rowOf(html, 30)).toContain('a certificate or credit expires in 1 day');
    expect(rowOf(html, 20)).toContain('membership lapses in 30 days without activity');
    expect(rowOf(html, 10)).toContain('the annual certificate has not arrived');
    for (const gone of ['Expected by 2026-01-15', 'Due 2026-05-02', 'Last activity', CANARY]) expect(html, gone).not.toContain(gone);
    expect(html).not.toMatch(/\$/);
    expect(html).not.toContain('Showing the soonest findings only.');
    // Rules: a typed rule is not shown, and no rule control is drawn.
    for (const gone of ['24 months without activity', ...PHRASES]) expect(html, gone).not.toContain(gone);
    // A program nobody holds has no row, so neither its rule nor its name is drawn (SPEC.md A0.6).
    expect(html).not.toContain('ZQ42G Unheld');
    expect(board({ ...EMPTY, rules: [{ programId: 4, months: 12 }] })).not.toContain('ZQ42G Unheld');
    // A finding for an unknown membership marks no row.
    expect(board({ findings: [{ ...INSTRUMENT, membershipId: 99, programId: 99 }], hasMore: false, rules: [] })).not.toContain('data-attention="expiry"');
    expect(occurrences(board({ findings: fifty, hasMore: true, rules: [] }), 'Showing the soonest findings only.')).toBe(1);
    expect(board({ findings: fifty, hasMore: false, rules: [] })).not.toContain('Showing the soonest findings only.');

    // The card.
    expect(cardHtml([])).toBe('');
    const one = cardHtml([INSTRUMENT]);
    expect(one).toContain('ZQ42G Hotels (ZQ42G Ana) — a certificate or credit expires in 1 day');
    expect(one).not.toContain('more.');
    const three = cardHtml([INSTRUMENT, LAPSE, MISSING]);
    expect(three).toContain('And 2 more.');
    expect(three).toMatch(/<a [^>]*href="\/travel\/miles"[^>]*>Open<\/a>/);
    expect(three).not.toContain(CANARY);
    expect(cardHtml([INSTRUMENT], null)).not.toContain('ZQ42G');

    // Source scans.
    const src = read(SECTION_FILE);
    // P8-42i12: the rule form's file and the row expansion are gone, and no component carries their words;
    // the cap sentence stays once in the table; the old section's file is gone; nothing forbidden.
    expect(src).toBe('');
    for (const gone of ['components/LoyaltyInactivityRule.tsx', 'components/LoyaltyRowExpansion.tsx']) expect(existsSync(join(WEB, gone)), gone).toBe(false);
    for (const f of readdirSync(join(WEB, 'components')).filter((x) => x.endsWith('.tsx'))) {
      for (const p of [...PHRASES, 'Last activity']) expect(read(`components/${f}`), `${p} in ${f}`).not.toContain(p);
    }
    expect(occurrences(read('components/TravelBalancesTable.tsx'), 'Showing the soonest findings only.')).toBe(1);
    expect(existsSync(join(WEB, 'components/LoyaltyExpirySection.tsx'))).toBe(false);
    for (const s of FORBIDDEN_SECTION) expect(src, s).not.toContain(s);
    expect(src).not.toMatch(/(total|count|miles|credits)\s*[:=]/);
    const cardSrc = read(CARD_FILE);
    for (const s of [...FORBIDDEN_CARD, 'balance']) expect(cardSrc, s).not.toContain(s);
    expect(occurrences(read('components/LoyaltyInboxReadPanel.tsx'), 'Needs attention: ')).toBe(1);

    // The client: one route, the id alone in the path, the request body as the contract shapes it.
    const sent: { url: string; init: RequestInit }[] = [];
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      sent.push({ url, init });
      return new Response(JSON.stringify({ success: true, data: { rule: { programId: 3, months: 24 } } }), { status: 200 });
    });
    expect(typeof client.saveInactivityRule).toBe('function');
    expect(await client.saveInactivityRule(3, { months: 24 })).toEqual({ ok: true });
    expect(await client.saveInactivityRule(3, { months: null })).toEqual({ ok: true });
    expect(sent.map((s) => s.url)).toEqual(['/api/v1/loyalty/programs/3/inactivity', '/api/v1/loyalty/programs/3/inactivity']);
    expect(sent.map((s) => s.init.method)).toEqual(['POST', 'POST']);
    for (const s of sent) accepts('LoyaltyInactivityRuleRequestSchema', JSON.parse(String(s.init.body)));
    expect(JSON.parse(String(sent[0].init.body))).toEqual({ months: 24 });
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ success: false, error: { code: 'INVALID_INPUT', message: 'ZQ42G fixed refusal.' } }), { status: 400 }));
    expect(await client.saveInactivityRule(3, { months: 24 })).toEqual({ ok: false, message: 'ZQ42G fixed refusal.' });
    vi.stubGlobal('fetch', async () => { throw new Error('offline'); });
    expect(await client.saveInactivityRule(3, { months: 24 })).toEqual({ ok: false, message: 'The server could not be reached. Try again.' });
    const clientSrc = read(CLIENT_FILE);
    expect(clientSrc.match(/`[^`]*\$\{[^`]*`/g)).toEqual(['`/api/v1/loyalty/programs/${programId}/inactivity`']);

    // Wiring.
    const dash = read('app/dashboard/page.tsx');
    expect(dash).toMatch(/import \{ loadLoyaltyExpiry \} from '@\/lib\/loyaltyAlertStore';/);
    expect(dash).toMatch(/import LoyaltyFindingsCard from '@\/components\/LoyaltyFindingsCard';/);
    expect(dash).not.toContain('@b8/contracts/findings');
    const page = read('app/travel/miles/page.tsx');
    expect(page).toMatch(/await Promise\.all\(\[[^\]]*loadLoyaltyExpiry\(\)[^\]]*\]\)/);
  });
});
