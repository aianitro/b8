// PL2b — the trip link in the /places UI and the Places section of /trips/[id], by source and by static
// render (PL2b-UI1 to UI6), in the style of PL2's `placePlansUi.test.ts` and PL2a's
// `placePlansFreeUi.test.ts`: no browser and no jsdom. What the controls do when tapped at 1440 and 390 px
// is the scratch harness's (SPEC.md HARNESS).
//
// EVERYTHING IS FABRICATED: `ZQPL2B` names, made-up ids, literal dates, generic place names.

import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import { describe, expect, it, vi } from 'vitest';
import type { PlaceMember } from '@b8/contracts/places';
import type { PlacePlan, PlanTripOption, TripPlaces as TripPlacesData } from '@b8/contracts/placePlans';
import PlacePlans from '@/components/PlacePlans';
import PlacePlanForm from '@/components/PlacePlanForm';
import TripPlaces from '@/components/TripPlaces';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }) }));

const WEB = fileURLToPath(new URL('../', import.meta.url));
const read = (f: string) => readFileSync(join(WEB, f), 'utf8');
const strip = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/[^\n]*/g, '$1');
const PLAN_COMPONENTS = readdirSync(join(WEB, 'components')).filter((f) => /^PlacePlan[A-Za-z]*\.tsx$/.test(f)).map((f) => `components/${f}`);
const COMPONENTS = [...PLAN_COMPONENTS, 'components/TripPlaces.tsx'];

const parse = (file: string, text: string) => ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
function walk(node: ts.Node, visit: (n: ts.Node) => void): void {
  visit(node);
  ts.forEachChild(node, (c) => walk(c, visit));
}
/** Every `<input>`, `<select>` and `<textarea>` in `text` (by its line), and the ones missing the 16 px class. */
function fieldScan(file: string, text: string): { fields: string[]; problems: string[] } {
  const sf = parse(file, text);
  const fields: string[] = [];
  const problems: string[] = [];
  walk(sf, (n) => {
    if (!ts.isJsxSelfClosingElement(n) && !ts.isJsxOpeningElement(n)) return;
    const tag = n.tagName.getText(sf);
    if (!['input', 'select', 'textarea'].includes(tag)) return;
    const where = `${file}:${sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1} <${tag}>`;
    fields.push(where);
    const cls = n.attributes.properties.find((p) => ts.isJsxAttribute(p) && p.name.getText(sf) === 'className');
    const raw = cls && ts.isJsxAttribute(cls) ? cls.initializer?.getText(sf) ?? '' : '';
    // A className built from the file's FIELD constant carries the classes through it.
    const value = raw.includes('FIELD') ? `${raw} ${text.match(/const FIELD = '([^']*)'/)?.[1] ?? ''}` : raw;
    if (!/(^|[\s"'`])text-base sm:text-sm([\s"'`]|$)/.test(value)) problems.push(where);
  });
  return { fields, problems };
}

const MEMBERS: PlaceMember[] = [
  { id: 4, displayName: 'ZQPL2B Alice', pinColor: 'blue', counts: { countries: 1, states: 0, parks: 0 } },
  { id: 9, displayName: 'ZQPL2B Bob', pinColor: 'orange', counts: { countries: 0, states: 0, parks: 0 } },
];
const TODAY = '2027-03-12';
const plan = (id: number, kind: PlacePlan['kind'], code: string, date: string, memberIds: number[]): PlacePlan => ({ id, kind, code, date, memberIds });
const rowOf = (html: string, id: number) => {
  const start = html.indexOf(`data-plan-row="${id}"`);
  return html.slice(start, html.indexOf('</li>', start));
};
const option = (id: number, name: string, periodStart: string, periodEnd: string): PlanTripOption =>
  ({ id, name, periodLabel: `${periodStart} to ${periodEnd}`, periodStart, periodEnd });
const TRIPS: PlanTripOption[] = [
  option(31, 'ZQPL2B Spring', '2027-04-01', '2027-04-05'),
  option(32, 'ZQPL2B Summer', '2027-07-01', '2027-07-09'),
];
const optionsOf = (select: string) => [...select.matchAll(/<option value="([^"]*)"( selected="")?>([^<]*)<\/option>/g)]
  .map((m) => ({ value: m[1], selected: m[2] !== undefined, text: m[3] }));
const tripSelect = (html: string) => html.match(/<select data-plan-field="trip"[\s\S]*?<\/select>/)?.[0] ?? '';

describe('trip link UI (PL2b-UI1 to UI6)', () => {
  it('PL2b-UI1: every field carries text-base sm:text-sm, the new totals are exact, and the scan catches a bad field', () => {
    const scans = COMPONENTS.map((f) => fieldScan(f, read(f)));
    expect(scans.flatMap((s) => s.problems)).toEqual([]);
    // PL2a's eight plus the Trip select, in the plan components; one plan select on the trip page.
    expect(PLAN_COMPONENTS.flatMap((f) => fieldScan(f, read(f)).fields)).toHaveLength(9);
    expect(fieldScan('components/PlacePlanForm.tsx', read('components/PlacePlanForm.tsx')).fields).toHaveLength(6);
    expect(fieldScan('components/TripPlaces.tsx', read('components/TripPlaces.tsx')).fields).toHaveLength(1);
    expect(read('components/PlacePlanForm.tsx')).toMatch(/<select data-plan-field="trip" [^>]*className=\{`\$\{FIELD\} min-h-11 sm:min-h-0`\}/);
    // The scan is not vacuous.
    expect(fieldScan('x.tsx', 'const a = <select data-plan-field="trip" className="text-sm" />;').problems).toEqual(['x.tsx:1 <select>']);
    expect(fieldScan('x.tsx', 'const FIELD = \'text-sm\'; const a = <select className={FIELD} />;').problems).toEqual(['x.tsx:1 <select>']);
  });

  it('PL2b-UI2: a linked row has one trip link to /trips/<id> whose text is the name, never in a label or title, rendered as text and wrapping', () => {
    const linked: PlacePlan = { ...plan(1, 'country', 'JP', '2027-05-02', [4]), trip: { id: 31, name: 'ZQPL2B Spring' } };
    const html = renderToStaticMarkup(createElement(PlacePlans, { today: TODAY, plans: [linked], members: MEMBERS, who: null }));
    const row = rowOf(html, 1);
    const anchors = [...row.matchAll(/<a [^>]*>[^<]*<\/a>/g)].map((m) => m[0]);
    expect(anchors).toHaveLength(1);
    expect(anchors[0]).toContain('data-plan-trip=""');
    expect(anchors[0]).toMatch(/href="\/travel\/31"/); // TV1b: an item's page is /travel/<id>
    expect(anchors[0].match(/>([^<]*)<\/a>$/)?.[1]).toBe('ZQPL2B Spring');
    expect(anchors[0]).toMatch(/class="[^"]*\bbreak-words\b/);
    for (const m of row.matchAll(/(?:aria-label|title)="([^"]*)"/g)) expect(m[1]).not.toContain('ZQPL2B Spring');
    // The link is outside every button: it sits in its own line, which holds no button, and every
    // button in the row is closed before the line opens.
    const line = row.match(/<p data-plan-trip-line=""[\s\S]*?<\/p>/)?.[0] ?? '';
    expect(line).toContain('data-plan-trip=""');
    expect(line).not.toContain('<button');
    const before = row.slice(0, row.indexOf('data-plan-trip-line'));
    expect(before.match(/<button/g)?.length).toBe(before.match(/<\/button>/g)?.length);
    // Markup in a name is text.
    const odd: PlacePlan = { ...linked, trip: { id: 31, name: '<b>x</b>&amp;' } };
    const oddRow = rowOf(renderToStaticMarkup(createElement(PlacePlans, { today: TODAY, plans: [odd], members: MEMBERS, who: null })), 1);
    expect(oddRow).toContain('&lt;b&gt;x&lt;/b&gt;&amp;amp;');
    expect(oddRow).not.toMatch(/<b[\s>]/);
    // An 80-character unbroken name is carried whole, on the wrapping element.
    const long = 'Z'.repeat(80);
    const longRow = rowOf(renderToStaticMarkup(createElement(PlacePlans, { today: TODAY, plans: [{ ...linked, trip: { id: 31, name: long } }], members: MEMBERS, who: null })), 1);
    expect(longRow).toMatch(new RegExp(`<a [^>]*class="[^"]*break-words[^"]*"[^>]*>${long}</a>`));
  });

  it('PL2b-UI3: an unlinked row is unchanged: the PL2a render hash holds and no trip node is drawn', () => {
    const plans = [
      plan(1, 'country', 'AU', '2027-03-02', [4, 9]),
      plan(2, 'country', 'DE', '2027-02', [9]),
      plan(3, 'country', 'JP', '2027-03', [9]),
      plan(4, 'park', 'yose', '2027-03-12', [4]),
    ];
    const members: PlaceMember[] = [
      { id: 4, displayName: 'ZQPL2 Alice', pinColor: 'blue', counts: { countries: 1, states: 0, parks: 0 } },
      { id: 9, displayName: 'ZQPL2 Bob', pinColor: 'orange', counts: { countries: 0, states: 0, parks: 0 } },
    ];
    // The PL2a-UI6 hash, also with the trip options handed in (they reach only the closed forms).
    for (const trips of [undefined, null, TRIPS]) {
      const html = renderToStaticMarkup(createElement(PlacePlans, { today: TODAY, plans, members, trips, who: null }));
      expect(createHash('sha256').update(html).digest('hex')).toBe('abd000da2e0e68263988789f608ac0dc3c1caf6e7ab81c89d57e0fccbf9cb80a');
      expect(html).not.toContain('data-plan-trip');
    }
    // A linked and an unlinked row side by side: only the linked one has the extra line.
    const mixed = renderToStaticMarkup(createElement(PlacePlans, {
      today: TODAY, members: MEMBERS, who: null,
      plans: [{ ...plan(5, 'country', 'FR', '2027-05-01', [4]), trip: { id: 31, name: 'ZQPL2B Spring' } }, plan(6, 'country', 'DE', '2027-05-02', [4])],
    }));
    expect(rowOf(mixed, 5)).toContain('data-plan-trip=""');
    expect(rowOf(mixed, 6)).not.toContain('data-plan-trip');
    expect(rowOf(mixed, 6)).not.toContain('Trip');
  });

  it('PL2b-UI4: the Trip select starts at "No trip", a PUT always carries the stored trip, a held trip shows first, and a failed load is a sentence', () => {
    const form = strip(read('components/PlacePlanForm.tsx'));
    // The body: PL2a's line kept, then `tripId` added on every PUT, and on a POST only when chosen.
    expect(form).toContain("const body = mode === 'typed' ? { kind, code, name, date, memberIds } : { kind, code, date, memberIds };");
    expect(form).toContain('const sent = plan || tripId !== null ? { ...body, tripId } : body;');
    expect(form).toMatch(/planRequest\(plan \? 'PUT' : 'POST', [^;]*, sent\);/);
    // The state starts from the stored trip, and nothing but the select changes it.
    expect(form).toContain('const [tripId, setTripId] = useState<number | null>(plan?.trip?.id ?? null);');
    expect(form.match(/setTripId\(/g)).toHaveLength(1);
    // A new plan: "No trip" first, empty value, selected; the trips follow in the contract's order.
    const fresh = tripSelect(renderToStaticMarkup(createElement(PlacePlanForm, { today: TODAY, members: MEMBERS, defaultMemberIds: [4], trips: TRIPS, onDone: () => {} })));
    const freshOptions = optionsOf(fresh);
    expect(freshOptions[0]).toEqual({ value: '', selected: true, text: 'No trip' });
    expect(freshOptions.map((o) => o.value)).toEqual(['', '31', '32']);
    // An edit linked to an offered trip: that trip selected, "No trip" still first.
    const offered: PlacePlan = { ...plan(3, 'country', 'JP', '2027-07-03', [4]), trip: { id: 32, name: 'ZQPL2B Summer' } };
    const offeredOptions = optionsOf(tripSelect(renderToStaticMarkup(createElement(PlacePlanForm, { today: TODAY, members: MEMBERS, plan: offered, defaultMemberIds: [4], trips: TRIPS, onDone: () => {} }))));
    // The date 2027-07-03 overlaps Summer, so it is offered first after "No trip".
    expect(offeredOptions.map((o) => o.value)).toEqual(['', '32', '31']);
    expect(offeredOptions.filter((o) => o.selected).map((o) => o.value)).toEqual(['32']);
    // An edit linked to a trip that is no longer offered (it ended): its name is the selected FIRST option.
    const held: PlacePlan = { ...plan(3, 'country', 'JP', '2027-05-02', [4]), trip: { id: 77, name: 'ZQPL2B Ended' } };
    const heldOptions = optionsOf(tripSelect(renderToStaticMarkup(createElement(PlacePlanForm, { today: TODAY, members: MEMBERS, plan: held, defaultMemberIds: [4], trips: TRIPS, onDone: () => {} }))));
    expect(heldOptions[0]).toEqual({ value: '77', selected: true, text: 'ZQPL2B Ended' });
    expect(heldOptions[1]).toEqual({ value: '', selected: false, text: 'No trip' });
    // The trips failed to load: one sentence, no select, and the body still carries the stored trip
    // (the state above is the only source of `tripId`, so nothing in the failed branch can clear it).
    const failed = renderToStaticMarkup(createElement(PlacePlanForm, { today: TODAY, members: MEMBERS, plan: held, defaultMemberIds: [4], trips: null, onDone: () => {} }));
    expect(failed.match(/Trips could not be loaded\./g)).toHaveLength(1);
    expect(failed).not.toContain('data-plan-field="trip"');
    expect(form).toMatch(/\{trips === null \? \([\s\S]*Trips could not be loaded\.[\s\S]*\) : \(/);
  });

  it('PL2b-UI5: the trip page section lists linked plans with labels, dates and Unlink, and its empty, ended and failed states are sentences', () => {
    const typed: PlacePlan = { id: 1, kind: 'country', code: 'JP', name: 'Kyoto', date: '2027-04-02', memberIds: [4, 9], trip: { id: 31, name: 'ZQPL2B Spring' } };
    const catalog: PlacePlan = { ...plan(2, 'country', 'JP', '2027-04', [9]), trip: { id: 31, name: 'ZQPL2B Spring' } };
    const available = [plan(7, 'country', 'FR', '2027-04-03', [4]), plan(5, 'country', 'DE', '2027-03-20', [9])];
    const data: TripPlacesData = { today: TODAY, linked: [typed, catalog], available };
    const html = renderToStaticMarkup(createElement(TripPlaces, { tripId: 31, ended: false, data, members: MEMBERS }));
    expect(html).toMatch(/<h2 [^>]*>Places<\/h2>/);
    const rows = [...html.matchAll(/<li [^>]*data-trip-place="(\d+)"[\s\S]*?<\/li>/g)];
    expect(rows.map((r) => r[1])).toEqual(['1', '2']);
    expect(rows[0][0]).toContain('>Kyoto, Japan<');
    expect(rows[0][0]).toContain('>2 Apr 2027<');
    expect(rows[1][0]).toContain('>Japan<');
    expect(rows[1][0]).toContain('>Apr 2027<');
    expect([...rows[0][0].matchAll(/data-trip-place-dot="(\d+)"/g)].map((m) => m[1])).toEqual(['4', '9']);
    for (const [row, label] of [[rows[0][0], 'Kyoto, Japan'], [rows[1][0], 'Japan']] as const) {
      const unlink = [...row.matchAll(/<button [^>]*>Unlink<\/button>/g)];
      expect(unlink).toHaveLength(1);
      expect(unlink[0][0].match(/aria-label="([^"]*)"/)?.[1]).toContain(label);
    }
    expect(html).toMatch(/<a [^>]*href="\/travel"/);
    // The Add select keeps the order handed in.
    const pick = html.match(/<select data-trip-place-pick=""[\s\S]*?<\/select>/)![0];
    expect([...pick.matchAll(/<option value="(\d+)"/g)].map((m) => m[1])).toEqual(['7', '5']);
    expect(html).toContain('data-trip-place-add=""');
    // None linked.
    const none = renderToStaticMarkup(createElement(TripPlaces, { tripId: 31, ended: false, data: { today: TODAY, linked: [], available }, members: MEMBERS }));
    expect(none).toContain('>No places linked yet.<');
    expect(none).not.toContain('data-trip-place="');
    // Nothing to add, not ended: no Add button and no empty select.
    const nothing = renderToStaticMarkup(createElement(TripPlaces, { tripId: 31, ended: false, data: { today: TODAY, linked: [typed], available: [] }, members: MEMBERS }));
    expect(nothing).not.toContain('data-trip-place-add');
    expect(nothing).not.toContain('<select');
    expect(nothing).toMatch(/<a [^>]*href="\/travel"/);
    // Ended: the sentence, no Add control, Unlink kept.
    const ended = renderToStaticMarkup(createElement(TripPlaces, { tripId: 31, ended: true, data, members: MEMBERS }));
    expect(ended).toContain('>This trip has ended, so places can no longer be added.<');
    expect(ended).not.toContain('data-trip-place-add');
    expect(ended).not.toContain('<select');
    expect([...ended.matchAll(/>Unlink<\/button>/g)]).toHaveLength(2);
    // A failed load is its own sentence, never the empty one.
    const failed = renderToStaticMarkup(createElement(TripPlaces, { tripId: 31, ended: false, data: null, members: MEMBERS }));
    expect(failed).toContain('>Places could not be loaded.<');
    expect(failed).not.toContain('No places linked yet.');
    expect(failed).toMatch(/<a [^>]*href="\/travel"/);
    // No figure anywhere in the empty state.
    expect(none.replace(/<[^>]+>/g, ' ')).not.toMatch(/\b0\b/);
  });

  it('PL2b-UI6: the PL2 UI rules hold for the new code, neither page reads a clock, and both stay server components', () => {
    for (const f of COMPONENTS) {
      const code = strip(read(f));
      expect(code, f).not.toMatch(/\.reduce\(/);
      expect(code, f).not.toMatch(/window\.confirm|(^|[^.\w])confirm\(/);
      expect(code, f).not.toMatch(/dangerouslySetInnerHTML/);
      expect(read(f), f).not.toMatch(/mapWorld|mapUs/);
      expect(read(f), f).not.toMatch(/from '@b8\/contracts\/trips'|from '\.\/trips'/);
      expect(code, f).not.toMatch(/new Date\(|Date\.now|Date\.UTC/);
      for (const m of code.matchAll(/\.length\b(?!\s*(?:===\s*0|>\s*0|\?))/g)) expect(`${f}: .length at ${m.index}`).toBe('no .length shown as a figure');
    }
    // TV1b: /places and /trips/[id] became /travel and /travel/[id]; neither renders the old plan-keyed Places section
    // or the plan form's trip options any more (D3, D8), so the three source pins on them are gone with it.
    for (const page of ['app/travel/page.tsx', 'app/travel/[id]/page.tsx']) {
      expect(strip(read(page)), page).not.toMatch(/Date\.now|new Date\(/);
      expect(read(page).trimStart().startsWith("'use client'"), page).toBe(false);
      expect(read(page), page).not.toMatch(/^['"]use client['"]/m);
    }
    expect(read('app/travel/[id]/page.tsx')).not.toMatch(/loadTripPlaces|<TripPlaces/);
    expect(read('app/travel/page.tsx')).not.toMatch(/loadTripOptions/);
  });
});
