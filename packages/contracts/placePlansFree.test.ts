// PL2a contract tests, cases PL2a-C1, C4, C7 and C9 (plan/tasks/PL2a-places-free-plans/SPEC.md), kept by TV1d for the
// functions the travel item still uses (`normalizePlanName`, `planPlaceLabel`, `parsePlanDate`, `formatPlanDate`, the
// layering rule). Cases C2, C3, C5, C6 and C8 tested the plan request and response schemas, `comparePlans`, `planNameKey`
// and `yearForMarkedVisit`, which TV1d removed with the old plan model; the C7 assertions about `planStart`, `planYear`,
// `planDateProblem` and `planIsPast` went with those functions. Pure: no database, no network, no clock. Invisible
// characters are written as escapes so the cases cannot be altered by an editor. Place names are generic.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  PLACE_PLAN_NAME_MAX,
  formatPlanDate,
  normalizePlanName,
  parsePlanDate,
  planPlaceLabel,
} from './placePlans';

const EMOJI = '\u{1F600}';

describe('PL2a-C1 normalizePlanName', () => {
  it('has a maximum of 60 code points', () => {
    expect(PLACE_PLAN_NAME_MAX).toBe(60);
  });

  it.each([
    ['Kyoto', 'Kyoto'],
    ['  Kyoto ', 'Kyoto'],
    [' Kyoto　', 'Kyoto'],
    [' Kyoto ', 'Kyoto'],
    ['Big   Sur', 'Big Sur'],
    [' Big   Sur ', 'Big Sur'],
    ['Big 　Sur', 'Big Sur'],
    ['Big Sur', 'Big Sur'],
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
    ['no-break space only', ' '],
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
    const inputs = ['  Big   Sur ', 'Café', EMOJI.repeat(60), 'a<b>&c', '　Kyoto ', 'O’Hare'];
    for (const raw of inputs) {
      const once = normalizePlanName(raw);
      expect(once, raw).not.toBeNull();
      expect(normalizePlanName(once)).toBe(once);
    }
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

describe('PL2a-C7 PL2 functions unchanged', () => {
  it('parsePlanDate and formatPlanDate give the PL2 values', () => {
    expect(parsePlanDate('2027-03-12')?.start).toBe('2027-03-12');
    expect(parsePlanDate('2027-02-29')).toBeNull();
    expect(formatPlanDate('2027-03-05')).toBe('5 Mar 2027');
    expect(formatPlanDate('2027-03')).toBe('Mar 2027');
  });

  it('a free-form plan object gives the same answers as its catalog twin for the date functions', () => {
    const free = { id: 1, kind: 'country', code: 'JP', name: 'Kyoto', date: '2027-03', memberIds: [1] };
    const twin = { id: 1, kind: 'country', code: 'JP', date: '2027-03', memberIds: [1] };
    expect(parsePlanDate(free.date)?.start).toBe(parsePlanDate(twin.date)?.start);
    expect(formatPlanDate(free.date)).toBe(formatPlanDate(twin.date));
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

  it('the barrel does not need to change: the kept exports come through placePlans', async () => {
    const barrel = await import('./index');
    expect(barrel.normalizePlanName).toBe(normalizePlanName);
    expect(barrel.planPlaceLabel).toBe(planPlaceLabel);
  });
});
