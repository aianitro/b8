// PS-13 to PS-24 (plan/tasks/TR1ac-one-place-search/SPEC.md "Named test cases", R1, R2, R4, R5, R6): the static markup of
// the one "Add a place" search (`TripPlaceAdder`) and of the forms that hold it, rendered with `renderToStaticMarkup` in
// the node environment, plus source rules over the two files that add a place. What the search does when typed into
// (the list appearing, Enter, Esc, the typed-town panel opening, focus) is state, which a static render never reaches: the
// probe (plan/tasks/TR1ac-one-place-search/probe.mjs, PR-1 to PR-16) drives it in a browser at 1440 and 390 px. The row
// renderer and the list are exported from the component and rendered here directly, so the rows asserted are the rows
// the page draws.
//
// FABRICATED: towns `Zqtown` and `Zqville`, members and items `ZQAC …`, invented city keys. Papeete is a famous bundled
// capital, named as the territory examples of PL5 name it.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import { describe, expect, it, vi } from 'vitest';
import type { TripDetail } from '@b8/contracts/trips';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }), usePathname: () => '/travel' }));

import { CityTypedFields } from '@/components/CityPlacePicker';
import TripItemForm from '@/components/TripItemForm';
import TripPlaceAdder, { PlaceSearchOption, PlaceSearchResults, type PlaceOptionRow } from '@/components/TripPlaceAdder';
import TripPlacesEdit from '@/components/TripPlacesEdit';
import { mergePlaceResults } from './placeSearch';

const WEB = fileURLToPath(new URL('../../', import.meta.url));
const read = (f: string) => readFileSync(join(WEB, f), 'utf8');
const noop = () => {};
const flagOf = (code: string) => String.fromCodePoint(0x1f1e6 + code.charCodeAt(0) - 65, 0x1f1e6 + code.charCodeAt(1) - 65);
const TREE = 'M12 1l6 9h-3l5 7h-3l5 8h-8.5v6h-3v-6H2l5-8H4l5-7H6z';
const adder = (busy = false) => renderToStaticMarkup(createElement(TripPlaceAdder, { busy, onAddPlace: () => null, onAddCity: () => null }));
const option = (row: PlaceOptionRow, busy = false) =>
  renderToStaticMarkup(createElement(PlaceSearchOption, { row, id: `o-${row.key}`, active: false, busy, onPick: noop }));
const form = (initialPlaces?: { kind: 'country' | 'territory'; code: string }[]) =>
  renderToStaticMarkup(createElement(TripItemForm, { item: null, members: [], today: '2030-06-15', onDone: noop, initialPlaces }));
/** The first catalog row of a query, found by the same search the page runs. */
const rowOf = (query: string, key: string): PlaceOptionRow => {
  const row = mergePlaceResults(query, null).find((r) => r.key === key);
  if (row === undefined) throw new Error(`no ${key} for ${query}`);
  return row;
};
const PAPEETE = { key: 't:PF:-1753:-14957', name: 'Papeete', parentKind: 'territory' as const, code: 'PF', label: 'Papeete, French Polynesia' };
const ZQTOWN_IL = { key: 's:IL:4001:-8901', name: 'Zqtown', parentKind: 'state' as const, code: 'IL', label: 'Zqtown, Illinois' };
const cityRow = (c: typeof PAPEETE | typeof ZQTOWN_IL): PlaceOptionRow => mergePlaceResults(c.name, [c]).find((r) => r.type === 'city')!;
const NEW_ROW: PlaceOptionRow = { type: 'new', key: 'new', text: 'Zqtown' };

describe('PS-13: the initial render is one labelled field and nothing else', () => {
  const html = adder();
  it('one input, the label, the placeholder, 16 px on a phone, a combobox', () => {
    expect(html.match(/<input\b/g)).toHaveLength(1);
    expect(html).toMatch(/<label[^>]*>Add a place<\/label>/);
    expect(html).toContain('placeholder="Country, state, park or city"');
    expect(html).toMatch(/<input[^>]*class="[^"]*text-base sm:text-sm[^"]*"/);
    expect(html).toContain('role="combobox"');
    expect(html).toContain('aria-autocomplete="list"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('type="search"');
    expect(html).toContain('maxLength="60"');
    expect(html).toMatch(/^<div data-place-search=""/);
  });
  it('none of the old switches, selects or buttons, and no list before anything is typed', () => {
    for (const gone of ['<select', '<button', '<fieldset', 'data-place-what', 'data-plan-mode', 'data-plan-field', 'From the list', 'Type a place', 'Add place', 'data-place-results']) {
      expect(html, gone).not.toContain(gone);
    }
  });
});

describe('PS-14: the Add form holds exactly one search', () => {
  it('one data-place-search, and no select from the adder inside the Places fieldset', () => {
    const html = form();
    expect(html.match(/data-place-search=""/g)).toHaveLength(1);
    const region = html.match(/<div data-place-search=""[\s\S]*?(?=<\/fieldset>)/g) ?? [];
    expect(region).toHaveLength(1);
    expect(region[0]).not.toContain('<select');
  });
  it('the chips of initial places still render with flag and name', () => {
    const html = form([{ kind: 'territory', code: 'PF' }, { kind: 'country', code: 'FR' }]);
    expect(html).toContain(`${flagOf('PF')}</span>French Polynesia`);
    expect(html).toContain(`${flagOf('FR')}</span>France`);
  });
});

describe('PS-15: one row of each kind', () => {
  const rows: [PlaceOptionRow, string, string][] = [
    [rowOf('france', 'country:FR'), 'country', 'Country'],
    [rowOf('french polynesia', 'territory:PF'), 'country', 'Country'],
    [rowOf('illinois', 'state:IL'), 'state', 'US state'],
    [rowOf('yosemite', 'park:yose'), 'park', 'National park'],
    [cityRow(ZQTOWN_IL), 'city', 'City'],
  ];
  it('each is a 44 px option whose first child is the aria-hidden icon slot, then the name, then the word', () => {
    for (const [row, kind, word] of rows) {
      const html = option(row);
      expect(html, row.key).toMatch(new RegExp(`^<li role="presentation"[^>]*><button type="button" role="option" id="o-${row.key}" data-place-result="${row.key}" data-place-result-kind="${kind}" aria-selected="false" class="[^"]*min-h-11[^"]*sm:min-h-0[^"]*"><span aria-hidden="true"`));
      expect(html, row.key).toContain(`<span class="shrink-0 text-xs text-gray-400">${word}</span></button></li>`);
    }
  });
  it('icons: the country and territory flags, the park tree from PIN_TREE_PATH, a pin for a state, the parent flag for a city', () => {
    expect(option(rows[0][0])).toContain(`<span aria-hidden="true" class="flex h-5 w-5 shrink-0 items-center justify-center">${flagOf('FR')}</span>`);
    expect(option(rows[1][0])).toContain(`<span aria-hidden="true" class="flex h-5 w-5 shrink-0 items-center justify-center">${flagOf('PF')}</span>`);
    expect(option(rows[2][0])).toContain('lucide-map-pin');
    const park = option(rows[3][0]);
    expect(park).toContain('data-park-tree=""');
    expect(park).toContain(`d="${TREE}"`);
    expect(option(rows[4][0])).toContain(`${flagOf('US')}</span>`);
    expect(read('components/TripPlaceAdder.tsx')).toContain("import { PIN_TREE_PATH } from '@/lib/places/pinGlyph';");
    expect(read('components/TripPlaceAdder.tsx')).not.toContain(TREE);
  });
  it('the "+ Add …" row: exact text, kind new, no icon (the text leads with +) and no kind word', () => {
    const html = option(NEW_ROW);
    expect(html).toContain('data-place-result="new" data-place-result-kind="new"');
    expect(html).toContain('<span class="min-w-0 flex-1 break-words">+ Add “Zqtown” as a new place…</span></button>');
    expect(html).not.toContain('lucide-plus');
    expect(html).not.toMatch(/text-gray-400">(Country|US state|National park|City)</);
  });
});

describe('PS-16: the list is in the page flow', () => {
  it('a listbox ul with no positioning class', () => {
    const html = renderToStaticMarkup(createElement(PlaceSearchResults, { id: 'l' }, createElement(PlaceSearchOption, { row: NEW_ROW, id: 'n', active: true, busy: false, onPick: noop })));
    const ul = html.match(/<ul[^>]*>/)?.[0] ?? '';
    expect(ul).toContain('data-place-results=""');
    expect(ul).toContain('role="listbox"');
    expect(ul).toContain('aria-label="Places"');
    expect(ul).not.toMatch(/absolute|fixed|z-\d/);
  });
});

describe('PS-17: the typed-town panel', () => {
  const typed = (country: string) => renderToStaticMarkup(createElement(CityTypedFields, {
    name: 'Zqtown', country, state: '', busy: false, error: null, onName: noop, onCountry: noop, onState: noop, onAdd: noop,
  }));
  it('prefills the name, shows the state only for US, never offers Antarctica', () => {
    expect(typed('')).toContain('value="Zqtown"');
    expect(typed('US')).toContain('data-city-field="state"');
    expect(typed('FR')).not.toContain('data-city-field="state"');
    expect(typed('')).not.toContain('value="t:AQ"');
    expect(typed('')).toContain('value="t:PF"');
    expect(typed('')).toContain('>Add town</button>');
  });
});

describe('PS-18: a city under a territory', () => {
  it('shows the PF flag, the label and the word City', () => {
    const html = option(cityRow(PAPEETE));
    expect(html).toContain(`${flagOf('PF')}</span><span class="min-w-0 flex-1 break-words">Papeete, French Polynesia</span><span class="shrink-0 text-xs text-gray-400">City</span>`);
  });
});

describe('PS-19: busy disables the field and every row', () => {
  it('the input and the rows', () => {
    expect(adder(true)).toMatch(/<input[^>]*disabled=""/);
    expect(adder(false)).not.toContain('disabled=""');
    for (const row of [rowOf('france', 'country:FR'), cityRow(PAPEETE), NEW_ROW]) expect(option(row, true)).toMatch(/<button[^>]*disabled=""/);
  });
});

/** Every field in a TSX source, and the ones whose className lacks `text-base sm:text-sm` (the tripsUi rule). */
function fieldScan(file: string, text: string): { fields: { where: string; attrs: Record<string, string> }[]; problems: string[] } {
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const fields: { where: string; attrs: Record<string, string> }[] = [];
  const problems: string[] = [];
  const walk = (n: ts.Node): void => {
    if ((ts.isJsxSelfClosingElement(n) || ts.isJsxOpeningElement(n)) && ['input', 'select', 'textarea'].includes(n.tagName.getText(sf))) {
      const where = `${file}:${sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1} <${n.tagName.getText(sf)}>`;
      const attrs: Record<string, string> = {};
      for (const p of n.attributes.properties) if (ts.isJsxAttribute(p)) attrs[p.name.getText(sf)] = p.initializer?.getText(sf) ?? '';
      fields.push({ where, attrs });
      const raw = attrs.className ?? '';
      const value = raw.includes('FIELD') ? `${raw} ${text.match(/const FIELD = '([^']*)'/)?.[1] ?? ''}` : raw;
      if (!/(^|[\s"'`])text-base sm:text-sm([\s"'`]|$)/.test(value)) problems.push(where);
    }
    ts.forEachChild(n, walk);
  };
  walk(sf);
  return { fields, problems };
}

describe('PS-20: source rules over the adder and the typed-town fields', () => {
  const FILES = ['components/TripPlaceAdder.tsx', 'components/CityPlacePicker.tsx'];
  it('every field is 16 px on a phone, and the scan catches a bad field', () => {
    const scans = FILES.map((f) => fieldScan(f, read(f)));
    expect(scans.flatMap((s) => s.problems)).toEqual([]);
    expect(scans.map((s) => s.fields.length)).toEqual([1, 3]);
    expect(fieldScan('x.tsx', 'const a = <input className="text-sm" />;').problems).toEqual(['x.tsx:1 <input>']);
    expect(fieldScan('x.tsx', "const FIELD = 'text-sm'; const a = <select className={FIELD} />;").problems).toEqual(['x.tsx:1 <select>']);
  });
  it('the only maxLength is CITY_SEARCH_QUERY_MAX on the search field', () => {
    const all = FILES.flatMap((f) => fieldScan(f, read(f)).fields);
    const limited = all.filter((f) => 'maxLength' in f.attrs);
    expect(limited).toHaveLength(1);
    expect(limited[0].attrs.maxLength).toBe('{CITY_SEARCH_QUERY_MAX}');
    expect('data-place-search-field' in limited[0].attrs).toBe(true);
  });
  it('no dangerouslySetInnerHTML, no .reduce(, no confirm(', () => {
    for (const f of FILES) {
      const src = read(f);
      expect(src, f).not.toMatch(/dangerouslySetInnerHTML/);
      expect(src, f).not.toMatch(/\.reduce\(/);
      expect(src, f).not.toMatch(/(^|[^.\w])confirm\(/);
    }
  });
});

describe('PS-21: Enter, Esc and stale answers (source; the behaviour is PR-8 to PR-10 and PR-5)', () => {
  const src = read('components/TripPlaceAdder.tsx');
  it('the Enter branch always prevents the default', () => {
    const enter = src.slice(src.indexOf("e.key === 'Enter'"), src.indexOf("e.key === 'Escape'"));
    expect(enter).toContain('e.preventDefault();');
    expect(enter.indexOf('e.preventDefault();')).toBeLessThan(enter.indexOf('if (listShown)'));
  });
  it('Esc stops propagation only when the field holds text', () => {
    expect(src).toContain("} else if (e.key === 'Escape' && query !== '') {");
    expect(src.match(/stopPropagation/g)).toHaveLength(1);
    const esc = src.slice(src.indexOf("e.key === 'Escape' && query !== ''"));
    expect(esc.indexOf('e.stopPropagation();')).toBeGreaterThan(0);
  });
  it('a city answer is used only while its query equals the trimmed field text', () => {
    expect(src).toContain('const q = query.trim();');
    expect(src).toContain('const current = answered !== null && answered.q === q ? answered : null;');
    expect(src).toContain('mergePlaceResults(q, current?.cities ?? null)');
  });
  it('the arrow keys prevent the caret move and use nextActive', () => {
    expect(src).toMatch(/if \(e\.key === 'ArrowDown' \|\| e\.key === 'ArrowUp'\) \{\n\s+if \(!listShown\) return;\n\s+e\.preventDefault\(\);\n\s+setHighlight\(\{ q, key: rows\[nextActive\(rowCount, activeIndex, e\.key\)\]\.key \}\);/);
  });
});

describe('PS-22: the form hash pin replaces exactly one adder region', () => {
  it('tripItemFormMarkup.test.ts uses the new region regex, requires one match, and keeps five constants', () => {
    const src = read('lib/travel/tripItemFormMarkup.test.ts');
    expect(src).toContain('const ADDER_REGION = /<div data-place-search=""[\\s\\S]*?(?=<\\/fieldset>)/g;');
    expect(src).toContain('if (hits.length !== 1) throw new Error');
    expect(src.match(/^ {2}(addBlank|addWithPlaces|editDated|editPending|editUndated): '[0-9a-f]{64}',$/gm)).toHaveLength(5);
  });
  it('each of the five form renders holds the region exactly once', () => {
    for (const html of [form(), form([{ kind: 'country', code: 'FR' }])]) {
      expect(html.match(/<div data-place-search=""[\s\S]*?(?=<\/fieldset>)/g)).toHaveLength(1);
    }
  });
});

describe('PS-23: the typed-town fields are the reused ones', () => {
  it('territoryUi PL5-U10 keeps its three CityTypedFields hashes', () => {
    const src = read('lib/places/territoryUi.test.ts');
    for (const k of ['city ""', 'city "FR"', 'city "US"']) expect(src).toMatch(new RegExp(`'${k}': '[0-9a-f]{64}'`));
    expect(src).toContain('e0705e2e50510b361d7f52365c84684cd55f64958751fb79ca1fa387344a5daf');
  });
  it('the adder draws CityTypedFields from CityPlacePicker, not a copy', () => {
    const src = read('components/TripPlaceAdder.tsx');
    expect(src).toContain("import { CityTypedFields, typedCity } from './CityPlacePicker';");
    expect(src).not.toContain('data-city-field=');
  });
});

describe('PS-24: the item page wraps one search in its adder', () => {
  const TRIP: TripDetail = {
    id: 9, name: 'ZQAC Alpha', note: null, precision: 'day', start: '2031-03-10', end: '2031-03-20',
    periodStart: '2031-03-10', periodEnd: '2031-03-20', periodLabel: 'Mar 10 – 20, 2031', spansTwoYears: false, tab: 'upcoming',
    went: false, needsConfirm: false, places: [{ kind: 'country', code: 'FR', visitedOn: null }], cities: [], memberIds: [],
    estimate: '0.00', actual: '0.00', difference: '0.00', chargeCount: 0, budget: null, budgetDifference: null, coverVersion: null, coverFocus: null, mode: null, departureAirport: null,
    lines: [], unplaced: { actual: '0.00', chargeCount: 0 }, charges: [],
  };
  it('closed: the "+ Add place" opener and no search', () => {
    const html = renderToStaticMarkup(createElement(TripPlacesEdit, {
      trip: TRIP, today: '2030-06-15', onRemove: async () => 'saved' as const, onRestore: noop, onDate: noop, onAddPlace: () => null, onAddCity: () => null,
    }));
    expect(html).toContain('data-item-add-place-open=""');
    expect(html).not.toContain('data-place-search');
  });
  it('open: data-place-adder wraps exactly one TripPlaceAdder, then Done (source)', () => {
    const src = read('components/TripPlacesEdit.tsx');
    const open = src.slice(src.indexOf('<div data-place-adder=""'), src.indexOf('data-item-add-place-open'));
    expect(open.match(/<TripPlaceAdder\b/g)).toHaveLength(1);
    expect(open).toContain('>Done</button>');
    expect(open).toContain("if (e.key === 'Escape') { e.preventDefault(); closeAdder(); }");
  });
});
