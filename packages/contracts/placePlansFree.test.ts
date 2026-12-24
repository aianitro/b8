// PL2a contract tests, cases PL2a-C1 to PL2a-C9 (plan/tasks/PL2a-places-free-plans/SPEC.md). Pure: no database,
// no network, no clock. Every `today` below is a literal string. Place names are generic ("Kyoto", "Big Sur").

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  PLACE_PLAN_NAME_MAX,
  PlanCreateResponseSchema,
  PlanSchema,
  PlanWriteRequestSchema,
  PlansResponseSchema,
  comparePlans,
  formatPlanDate,
  normalizePlanName,
  parsePlanDate,
  planDateProblem,
  planIsPast,
  planNameKey,
  planPlaceLabel,
  planStart,
  planYear,
  yearForMarkedVisit,
} from './placePlans';
import type { PlacePlan } from './placePlans';

const EMOJI = '\u{1F600}';

describe('PL2a-C1 normalizePlanName', () => {
  it('has a maximum of 60 code points', () => {
    expect(PLACE_PLAN_NAME_MAX).toBe(60);
  });

  it.each([
    ['Kyoto', 'Kyoto'],
    ['  Kyoto ', 'Kyoto'],
    [' Kyoto　', 'Kyoto'],
    [' Kyoto ', 'Kyoto'],
    ['Big   Sur', 'Big Sur'],
    [' Big   Sur ', 'Big Sur'],
    ['Big 　Sur', 'Big Sur'],
    ['Big Sur', 'Big Sur'],
    ['Café', 'Café'],
    ['Café', 'Café'],
    ['O’Hare', 'O’Hare'],
    ['St. John’s', 'St. John’s'],
    ['a<b>&c', 'a<b>&c'],
    ['kyoto', 'kyoto'],
  ])('normalises %j to %j', (raw, expected) => {
    expect(normalizePlanName(raw)).toBe(expected);
  });

  it('accepts exactly 60 code points and refuses 61', () => {
    expect(normalizePlanName('a'.repeat(60))).toBe('a'.repeat(60));
    expect(normalizePlanName('a'.repeat(61))).toBeNull();
  });

  it('counts code points, not UTF-16 units: 60 emoji pass (120 units), 61 fail', () => {
    const sixty = EMOJI.repeat(60);
    expect(sixty.length).toBe(120);
    expect(normalizePlanName(sixty)).toBe(sixty);
    expect(normalizePlanName(EMOJI.repeat(61))).toBeNull();
  });

  it('counts the length after trimming and collapsing, not before', () => {
    expect(normalizePlanName(` ${'a'.repeat(60)} `)).toBe('a'.repeat(60));
    expect(normalizePlanName(`${'a'.repeat(30)}      ${'b'.repeat(29)}`)).toBe(`${'a'.repeat(30)} ${'b'.repeat(29)}`);
  });

  it.each([
    ['empty', ''],
    ['spaces only', '   '],
    ['one space', ' '],
    ['no-break space only', '  '],
    ['ideographic space only', '　'],
    ['tab inside', 'Ky\tto'],
    ['newline inside', 'Ky\nto'],
    ['carriage return', 'Ky\rto'],
    ['trailing tab', 'Kyoto\t'],
    ['NUL', 'Ky\u0000to'],
    ['C0 control', 'Ky\u0001to'],
    ['DEL', 'Ky\u007Fto'],
    ['C1 control', 'Ky\u0085to'],
    ['zero-width space (Cf)', 'Ky​to'],
    ['zero-width joiner (Cf)', 'Ky‍to'],
    ['bidi override (Cf)', 'Ky‮to'],
    ['byte order mark (Cf)', '﻿Kyoto'],
    ['private use (Co)', 'Kyto'],
    ['unassigned (Cn)', 'Ky͸to'],
    ['lone surrogate (Cs)', 'Ky\uD800to'],
    ['number', 123],
    ['null', null],
    ['undefined', undefined],
    ['object', {}],
    ['array', ['Kyoto']],
    ['boolean', true],
  ])('refuses %s', (_label, raw) => {
    expect(normalizePlanName(raw)).toBeNull();
  });

  it('is idempotent on every accepted input', () => {
    const inputs = ['  Big   Sur ', 'Café', EMOJI.repeat(60), 'a<b>&c', '　Kyoto ', 'O’Hare'];
    for (const raw of inputs) {
      const once = normalizePlanName(raw);
      expect(once, raw).not.toBeNull();
      expect(normalizePlanName(once)).toBe(once);
    }
  });
});

describe('PL2a-C2 request schema, additive', () => {
  const body = { kind: 'country', code: 'JP', date: '2027-03-12', memberIds: [1] };
  const named = (over: Record<string, unknown>) => PlanWriteRequestSchema.safeParse({ ...body, name: 'Kyoto', ...over });

  it('accepts every PL2 body unchanged (no name) and parses it with no name key', () => {
    for (const b of [
      body,
      { ...body, date: '2027-03' },
      { kind: 'state', code: 'DC', date: '2027-03', memberIds: [3] },
      { kind: 'park', code: 'yell', date: '2027-03-12', memberIds: [3] },
    ]) {
      const r = PlanWriteRequestSchema.safeParse(b);
      expect(r.success, JSON.stringify(b)).toBe(true);
      if (r.success) expect('name' in r.data).toBe(false);
    }
  });

  it('accepts a typed place under a country and under a state', () => {
    expect(named({}).success).toBe(true);
    expect(named({ kind: 'state', code: 'CA', name: 'Big Sur' }).success).toBe(true);
  });

  it('parses to the NORMALISED name', () => {
    const r = named({ name: '  Big   Sur ' });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.name).toBe('Big Sur');
    const decomposed = named({ name: 'Café' });
    expect(decomposed.success).toBe(true);
    if (decomposed.success) expect(decomposed.data.name).toBe('Café');
  });

  it('refuses a name under a park, reporting the issue on kind', () => {
    const r = named({ kind: 'park', code: 'yose' });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues.some((i) => i.path[0] === 'kind')).toBe(true);
  });

  it.each([
    ['empty name', { name: '' }],
    ['null name', { name: null }],
    ['number name', { name: 123 }],
    ['array name', { name: ['Kyoto'] }],
    ['blank name', { name: '   ' }],
    ['too long name', { name: 'a'.repeat(61) }],
    ['control character', { name: 'Ky\tto' }],
    ['zero-width space', { name: 'Ky​to' }],
    ['code outside the catalog', { code: 'ZZ' }],
    ['state code under country', { code: 'TX' }],
    ['unknown kind', { kind: 'city' }],
    ['extra key', { extra: 1 }],
  ])('refuses a typed place with %s', (_label, over) => {
    expect(named(over).success).toBe(false);
  });

  it('refuses a name with a missing date', () => {
    const noDate: Record<string, unknown> = { ...body, name: 'Kyoto' };
    delete noDate.date;
    expect(PlanWriteRequestSchema.safeParse(noDate).success).toBe(false);
  });

  it('reports a code outside the catalog on code', () => {
    const r = named({ code: 'ZZ' });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues.some((i) => i.path[0] === 'code')).toBe(true);
  });
});

describe('PL2a-C3 plan schema', () => {
  const plan = { id: 1, kind: 'country', code: 'JP', date: '2027-03-12', memberIds: [1, 2] };

  it('parses a PL2 plan with no name key at all', () => {
    const r = PlanSchema.safeParse(plan);
    expect(r.success).toBe(true);
    if (r.success) {
      expect('name' in r.data).toBe(false);
      expect(JSON.stringify(r.data)).toBe(JSON.stringify(plan));
      expect(JSON.stringify(r.data)).not.toContain('name');
    }
  });

  it('parses a free-form plan under a country and under a state', () => {
    const a = PlanSchema.safeParse({ ...plan, name: 'Kyoto' });
    expect(a.success).toBe(true);
    if (a.success) expect(a.data.name).toBe('Kyoto');
    expect(PlanSchema.safeParse({ ...plan, kind: 'state', code: 'CA', name: 'Big Sur' }).success).toBe(true);
  });

  it.each([
    ['name under a park', { kind: 'park', code: 'yose', name: 'Valley' }],
    ['un-normalised name', { name: ' Kyoto' }],
    ['doubled space', { name: 'Big  Sur' }],
    ['empty name', { name: '' }],
    ['null name', { name: null }],
    ['number name', { name: 5 }],
    ['control character', { name: 'Ky\u0001to' }],
    ['over-long name', { name: 'a'.repeat(61) }],
    ['decomposed name', { name: 'Café' }],
    ['extra key', { name: 'Kyoto', extra: 1 }],
  ])('refuses %s', (_label, over) => {
    expect(PlanSchema.safeParse({ ...plan, ...over }).success).toBe(false);
  });

  it('PlansResponseSchema and PlanCreateResponseSchema carry both kinds of plan', () => {
    const free = { ...plan, id: 2, name: 'Kyoto' };
    const r = PlansResponseSchema.safeParse({ today: '2027-03-12', plans: [plan, free] });
    expect(r.success).toBe(true);
    if (r.success) {
      expect('name' in (r.data.plans[0] as object)).toBe(false);
      expect(r.data.plans[1]?.name).toBe('Kyoto');
    }
    expect(PlanCreateResponseSchema.safeParse({ plan: free }).success).toBe(true);
    expect(PlanCreateResponseSchema.safeParse({ plan }).success).toBe(true);
  });
});

describe('PL2a-C4 planPlaceLabel', () => {
  it.each([
    [{ kind: 'country', code: 'JP', name: 'Kyoto' }, 'Kyoto, Japan'],
    [{ kind: 'state', code: 'CA', name: 'Big Sur' }, 'Big Sur, California'],
    [{ kind: 'country', code: 'JP' }, 'Japan'],
    [{ kind: 'country', code: 'JP', name: 'Japan' }, 'Japan, Japan'],
  ] as const)('labels %j as %s', (plan, label) => {
    expect(planPlaceLabel(plan)).toBe(label);
  });

  it('labels a park by its catalog name and an orphan as null', () => {
    const park = planPlaceLabel({ kind: 'park', code: 'yose' });
    expect(park).toEqual(expect.any(String));
    expect(park).toContain('Yosemite');
    expect(planPlaceLabel({ kind: 'country', code: 'ZZ' })).toBeNull();
    expect(planPlaceLabel({ kind: 'country', code: 'ZZ', name: 'Nowhere' })).toBeNull();
  });
});

describe('PL2a-C5 order', () => {
  type Fixture = Pick<PlacePlan, 'id' | 'kind' | 'code' | 'date' | 'name'>;
  const base = { kind: 'country', code: 'JP', date: '2027-03-12' } as const;
  const catalog: Fixture = { id: 1, ...base };
  const kyoto: Fixture = { id: 2, ...base, name: 'Kyoto' };
  const osaka: Fixture = { id: 3, ...base, name: 'Osaka' };
  const eclair: Fixture = { id: 4, ...base, name: 'Éclair' };
  const fullwidth: Fixture = { id: 5, ...base, name: 'Ａlpha' };
  const astral: Fixture = { id: 6, ...base, name: `${EMOJI} Fun` };
  const osakaAgain: Fixture = { id: 7, ...base, name: 'Osaka' };
  const earlierCode: Fixture = { id: 8, kind: 'country', code: 'AU', date: '2027-03-12', name: 'Zed' };
  const expected = [8, 1, 2, 3, 7, 4, 5, 6];

  it('a catalog plan sorts before every named plan of the same key', () => {
    for (const named of [kyoto, osaka, eclair, fullwidth, astral]) {
      expect(comparePlans(catalog, named)).toBeLessThan(0);
      expect(comparePlans(named, catalog)).toBeGreaterThan(0);
    }
  });

  it('names sort in code point order, not UTF-16 order and not case-folded', () => {
    expect(comparePlans(kyoto, osaka)).toBeLessThan(0);
    expect(comparePlans(osaka, eclair)).toBeLessThan(0);
    expect(comparePlans(eclair, fullwidth)).toBeLessThan(0);
    // U+FF21 is one UTF-16 unit above the surrogate range start; the emoji is two units that begin with
    // U+D83D, which is BELOW U+FF21 in UTF-16 order. Code point order puts the emoji AFTER.
    expect(comparePlans(fullwidth, astral)).toBeLessThan(0);
    expect(comparePlans(astral, fullwidth)).toBeGreaterThan(0);
    const lower: Fixture = { id: 9, ...base, name: 'apple' };
    const upper: Fixture = { id: 10, ...base, name: 'Zebra' };
    expect(comparePlans(upper, lower)).toBeLessThan(0);
  });

  it('equal names fall back to id', () => {
    expect(comparePlans(osaka, osakaAgain)).toBeLessThan(0);
    expect(comparePlans(osakaAgain, osaka)).toBeGreaterThan(0);
    expect(comparePlans(osaka, osaka)).toBe(0);
  });

  it('the earlier keys still decide first', () => {
    expect(comparePlans(earlierCode, catalog)).toBeLessThan(0);
    const earlierDate: Fixture = { id: 20, ...base, date: '2027-03-11', name: 'Zzz' };
    expect(comparePlans(earlierDate, catalog)).toBeLessThan(0);
    const monthPlan: Fixture = { id: 21, ...base, date: '2027-03', name: 'Aaa' };
    expect(comparePlans(monthPlan, catalog)).toBeLessThan(0);
    const statePlan: Fixture = { id: 22, kind: 'state', code: 'CA', date: '2027-03-12' };
    expect(comparePlans(osaka, statePlan)).toBeLessThan(0);
  });

  it('a shuffled fixture of 8 plans yields the one expected order', () => {
    const all = [catalog, kyoto, osaka, eclair, fullwidth, astral, osakaAgain, earlierCode];
    const shuffles = [
      [astral, fullwidth, eclair, osakaAgain, osaka, kyoto, catalog, earlierCode],
      [kyoto, earlierCode, astral, catalog, osakaAgain, eclair, osaka, fullwidth],
      [...all],
      [...all].reverse(),
    ];
    for (const s of shuffles) {
      expect([...s].sort(comparePlans).map((p) => p.id)).toEqual(expected);
    }
  });

  it('the order is total and antisymmetric', () => {
    const all = [catalog, kyoto, osaka, eclair, fullwidth, astral, osakaAgain, earlierCode];
    for (const x of all) {
      for (const y of all) {
        if (x.id !== y.id) expect(comparePlans(x, y)).not.toBe(0);
        expect(Math.sign(comparePlans(x, y)) + 0).toBe(-Math.sign(comparePlans(y, x)) + 0);
      }
    }
  });

  it('a plan with no name key compares as before for every PL2 pair', () => {
    const a = { id: 1, kind: 'country', code: 'FR', date: '2027-03-01' } as const;
    const b = { id: 2, kind: 'country', code: 'FR', date: '2027-03' } as const;
    expect(comparePlans(a, b)).toBeLessThan(0);
    expect(comparePlans(a, { ...a, id: 3 })).toBeLessThan(0);
  });
});

describe('PL2a-C6 key equivalence', () => {
  // The database's lower() on the normalised name is the authority for these comparisons; planNameKey is the
  // contract's statement of it, and the fixtures below are the ones the migration blocks and the integration
  // tests also use, so the two are pinned equal on them.
  it('gives equal keys to case and spacing variants', () => {
    const key = planNameKey('Kyoto');
    for (const variant of ['kyoto', 'KYOTO', '  kyoto ', ' KyOtO', 'Kyoto ']) {
      expect(planNameKey(variant), variant).toBe(key);
    }
  });

  it('gives different keys to different names', () => {
    expect(planNameKey('Kyoto')).not.toBe(planNameKey('Osaka'));
    expect(planNameKey('Big Sur')).not.toBe(planNameKey('BigSur'));
  });

  it('throws RangeError for a name that is refused', () => {
    for (const bad of ['', '   ', 'a'.repeat(61), 'Ky\tto']) {
      expect(() => planNameKey(bad), JSON.stringify(bad)).toThrow(RangeError);
    }
  });

  it('is not full case folding: the sharp s and its upper-case spelling stay two plans', () => {
    expect(planNameKey('STRASSE')).not.toBe(planNameKey('straße'));
  });

  it('self-check: 24 names are idempotent, variants collide, and different names do not', () => {
    const names = [
      'Kyoto', 'Osaka', 'Big Sur', 'Springfield', 'Nara', 'Café', 'Éclair', 'Ａlpha', `${EMOJI} Fun`,
      'O’Hare', 'St. John’s', 'a<b>&c', 'a', 'Big Sur Two', 'Lake Placid', 'Salt Lake', 'Santa Fe',
      'San Juan', 'Mont Blanc', 'Cape Town', 'Rio', 'Bar Harbor', 'Oslo', 'Hilo',
    ];
    expect(names.length).toBeGreaterThanOrEqual(20);
    const keys = new Set<string>();
    for (const name of names) {
      const once = normalizePlanName(name);
      expect(once, name).toBe(name);
      expect(normalizePlanName(once)).toBe(once);
      const spaced = ` ${name.replace(/ /g, '   ')} `;
      expect(normalizePlanName(spaced), spaced).toBe(name);
      expect(planNameKey(spaced)).toBe(planNameKey(name));
      expect(planNameKey(name.toUpperCase())).toBe(planNameKey(name.toLowerCase()));
      keys.add(planNameKey(name));
    }
    expect(keys.size).toBe(names.length);
  });
});

describe('PL2a-C7 PL2 functions unchanged', () => {
  it('parsePlanDate, planStart, planYear and formatPlanDate give the PL2 values', () => {
    expect(parsePlanDate('2027-03-12')?.start).toBe('2027-03-12');
    expect(parsePlanDate('2027-02-29')).toBeNull();
    expect(planStart('2027-03')).toBe('2027-03-01');
    expect(planYear('2027-12-31')).toBe(2027);
    expect(formatPlanDate('2027-03-05')).toBe('5 Mar 2027');
    expect(formatPlanDate('2027-03')).toBe('Mar 2027');
  });

  it('planDateProblem and planIsPast give the PL2 values', () => {
    expect(planDateProblem('2027-03-12', '2027-03-12')).toBeNull();
    expect(planDateProblem('2027-03-11', '2027-03-12')).toContain('past');
    expect(planDateProblem('2027-03', '2027-03-31')).toBeNull();
    expect(planIsPast('2027-03-11', '2027-03-12')).toBe(true);
    expect(planIsPast('2027-03', '2027-03-31')).toBe(false);
  });

  it('a free-form plan object gives the same answers as its catalog twin for every date function', () => {
    const free = { id: 1, kind: 'country', code: 'JP', name: 'Kyoto', date: '2027-03', memberIds: [1] };
    const twin = { id: 1, kind: 'country', code: 'JP', date: '2027-03', memberIds: [1] };
    expect(planStart(free.date)).toBe(planStart(twin.date));
    expect(planIsPast(free.date, '2027-04-01')).toBe(planIsPast(twin.date, '2027-04-01'));
    expect(planDateProblem(free.date, '2027-03-31')).toBe(planDateProblem(twin.date, '2027-03-31'));
    expect(formatPlanDate(free.date)).toBe(formatPlanDate(twin.date));
  });
});

describe('PL2a-C8 visited year rule', () => {
  it('keeps an existing year, even a later one, and gives a null year the plan year', () => {
    const plan = { kind: 'country', code: 'JP', name: 'Kyoto', date: '2026-08-01' };
    expect(yearForMarkedVisit(null, plan.date)).toBe(2026);
    expect(yearForMarkedVisit(undefined, plan.date)).toBe(2026);
    expect(yearForMarkedVisit(2015, plan.date)).toBe(2015);
    expect(yearForMarkedVisit(2031, plan.date)).toBe(2031);
    expect(yearForMarkedVisit(null, '2026-08')).toBe(2026);
  });
});

describe('PL2a-C9 layering', () => {
  const source = readFileSync(fileURLToPath(new URL('./placePlans.ts', import.meta.url)), 'utf8');

  it('imports only zod, ./places and ./placesCatalog', () => {
    const specifiers = [...source.matchAll(new RegExp("^import[^;]*?from\\s+'([^']+)';", 'gm'))].map((m) => m[1]);
    expect(specifiers.length).toBeGreaterThan(0);
    for (const s of specifiers) expect(['zod', './places', './placesCatalog'], String(s)).toContain(s);
  });

  it('reads no clock and uses no locale comparison', () => {
    // Built by concatenation so this file does not contain the forbidden words itself.
    const forbidden = [
      'new Da' + 'te(',
      'Date' + '.now',
      'Date' + '.UTC',
      'locale' + 'Compare',
      'Intl' + '.Collator',
    ];
    for (const word of forbidden) expect(source.includes(word), word).toBe(false);
  });

  it('the barrel does not need to change: the new exports come through placePlans', async () => {
    const barrel = await import('./index');
    expect(barrel.normalizePlanName).toBe(normalizePlanName);
    expect(barrel.planPlaceLabel).toBe(planPlaceLabel);
    expect(barrel.planNameKey).toBe(planNameKey);
  });
});
