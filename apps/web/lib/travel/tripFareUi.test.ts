// TV1c — the fare block of a travel item on /travel/[id], by static render and by source (TV1c-U1 to TV1c-U9,
// plan/tasks/TV1-travel-unify/SPEC-TV1c.md Q5 and Q12), in the style of `fareWatchUi.test.ts`: no browser and no jsdom.
// The states come from `tripFareBlock` over a fabricated item and a literal `today`, exactly as the page computes them,
// so a state the page cannot reach is never drawn here either.
//
// EVERYTHING IS FABRICATED: `ZQTV` names, made-up ids, literal 2099 dates, the airports ATL, JFK, HND and NRT, round
// prices. Every expected price is built with the shared formatter, so no money-looking figure is written in this file.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import {
  fareDealPhrase, formatFarePrice, type FareAlertDeal, type FareCheck, type FareSettingsResponse, type FareSummary,
  type FareWatchDetailResponse,
} from '@b8/contracts/fares';
import type { TripPrecision, TripTab } from '@b8/contracts/trips';
import FareWatchSummary from '@/components/FareWatchSummary';
import FareWatchDialog from '@/components/FareWatchDialog';
import FareDealsCard from '@/components/FareDealsCard';
import { FARE_NEEDS_DATE_SENTENCE, tripFareBlock, tripFareWatchable, type TripFareBlockState } from './travelPage';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }) }));

const WEB = fileURLToPath(new URL('../../', import.meta.url));
const read = (f: string) => readFileSync(join(WEB, f), 'utf8');
const strip = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/[^\n]*/g, '$1');
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const buttons = (html: string) => [...html.matchAll(/<button\b[^>]*>([\s\S]*?)<\/button>/g)].map((m) => text(m[1]));

const TODAY = '2099-03-10';
const SETTINGS: Pick<FareSettingsResponse, 'configured' | 'homeAirports'> = { configured: true, homeAirports: ['ATL', 'JFK'] };

interface Item { precision: TripPrecision | null; periodEnd: string | null; went: boolean; needsConfirm: boolean; tab: TripTab }
const ITEMS = {
  day: { precision: 'day', periodEnd: '2099-04-12', went: false, needsConfirm: false, tab: 'upcoming' },
  month: { precision: 'month', periodEnd: '2099-05-31', went: false, needsConfirm: false, tab: 'upcoming' },
  year: { precision: 'year', periodEnd: '2099-12-31', went: false, needsConfirm: false, tab: 'upcoming' },
  pending: { precision: 'day', periodEnd: '2099-03-01', went: false, needsConfirm: true, tab: 'upcoming' },
  went: { precision: 'day', periodEnd: '2099-04-12', went: true, needsConfirm: false, tab: 'past' },
  ended: { precision: 'day', periodEnd: '2099-03-09', went: false, needsConfirm: false, tab: 'past' },
  undated: { precision: null, periodEnd: null, went: false, needsConfirm: false, tab: 'past' },
} satisfies Record<string, Item>;

/** The block exactly as the page draws it: the state from the item, today and whether a watch exists. */
function block(item: Item, summary: FareSummary | null, settings = SETTINGS, name = 'ZQTV Lisbon'): { state: TripFareBlockState; html: string } {
  const state = tripFareBlock(item, TODAY, summary !== null);
  return { state, html: renderToStaticMarkup(createElement(FareWatchSummary, { tripId: 7, name, state, summary, settings })) };
}
const SUMMARY: FareSummary = { price: 450, ageDays: 2, deal: true, lastFailed: false };

const check = (id: number, over: Partial<FareCheck> = {}): FareCheck => ({
  id, searchKey: '2099-04-05|2099-04-12|2|ATL,JFK|HND,NRT', outboundDate: '2099-04-05', returnDate: '2099-04-12', adults: 2,
  departureIds: 'ATL,JFK', arrivalIds: 'HND,NRT', checkedOn: '2099-03-09', status: 'ok', failure: null, price: 450,
  airlines: 'ZQTV Air', stops: 0, priceLevel: null, typicalLow: null, typicalHigh: null, ...over,
});
const DETAIL: FareWatchDetailResponse = {
  watch: { tripId: 7, destinations: ['HND', 'NRT'], nights: 7, targetPrice: 500 },
  current: SUMMARY,
  checks: [check(31), check(30, { checkedOn: '2099-03-08', status: 'empty', price: null, airlines: null, stops: null })],
  deals: [{ id: 5, kind: 'target', searchKey: '2099-04-05|2099-04-12|2|ATL,JFK|HND,NRT', price: 450, openedOn: '2099-03-09' }],
};
const dialog = (props: Partial<Parameters<typeof FareWatchDialog>[0]> = {}) => renderToStaticMarkup(createElement(FareWatchDialog, {
  tripId: 7, name: 'ZQTV Lisbon', watched: true, configured: true, homeAirports: ['ATL', 'JFK'], initialDetail: DETAIL, ...props,
}));

describe('the watchable rule (Q5)', () => {
  it('a day or month item that is upcoming, not went and not pending is watchable', () => {
    expect(tripFareWatchable(ITEMS.day, TODAY)).toBe(true);
    expect(tripFareWatchable(ITEMS.month, TODAY)).toBe(true);
    // The end day itself is not past.
    expect(tripFareWatchable({ ...ITEMS.day, periodEnd: TODAY }, TODAY)).toBe(true);
  });
  it('a year, undated, past, went or pending item is not watchable', () => {
    for (const k of ['year', 'undated', 'ended', 'went', 'pending'] as const) expect(tripFareWatchable(ITEMS[k], TODAY), k).toBe(false);
  });
  it('the block state follows the item and the watch, with Past always nothing', () => {
    const states = Object.fromEntries((Object.keys(ITEMS) as (keyof typeof ITEMS)[]).map((k) => [k, [tripFareBlock(ITEMS[k], TODAY, false), tripFareBlock(ITEMS[k], TODAY, true)]]));
    expect(states).toEqual({
      day: ['start', 'watched'], month: ['start', 'watched'], year: ['needsDate', 'history'], pending: ['none', 'history'],
      went: ['none', 'none'], ended: ['none', 'none'], undated: ['none', 'none'],
    });
  });
});

describe('TV1c-U1: S1, a watchable item with no watch', () => {
  it('draws one Watch fares opener with the item id and no fare line', () => {
    const { state, html } = block(ITEMS.day, null);
    expect(state).toBe('start');
    expect([...html.matchAll(/data-fare-open="(\d+)"/g)].map((m) => m[1])).toEqual(['7']);
    expect(buttons(html)[0]).toBe('Watch fares');
    expect(html).not.toContain('data-item-fare');
    expect(text(html.slice(0, html.indexOf('<dialog')))).not.toMatch(/No fare yet|Deal|\$/);
  });
  it('a month item is offered the same', () => {
    expect(buttons(block(ITEMS.month, null).html)[0]).toBe('Watch fares');
  });
});

describe('TV1c-U2: S2, a watchable item with a watch', () => {
  it('draws the fare line with the price, the age and Deal, and one Fares button', () => {
    const { state, html } = block(ITEMS.day, SUMMARY);
    expect(state).toBe('watched');
    expect(text(html)).toContain(`Fare ${formatFarePrice(450)} 2 days ago Deal`);
    expect(buttons(html).filter((b) => b !== '')).toEqual(['Fares']);
    expect(html.match(/data-fare-open=/g)).toHaveLength(1);
  });
  it('words the age today, 1 day ago and N days ago', () => {
    expect(text(block(ITEMS.day, { ...SUMMARY, ageDays: 0 }).html)).toContain(`${formatFarePrice(450)} today`);
    expect(text(block(ITEMS.day, { ...SUMMARY, ageDays: 1 }).html)).toContain(`${formatFarePrice(450)} 1 day ago`);
    expect(text(block(ITEMS.day, { ...SUMMARY, ageDays: 9 }).html)).toContain(`${formatFarePrice(450)} 9 days ago`);
  });
  it('says No fare yet for a null price, never a zero, and Last check failed', () => {
    const html = block(ITEMS.day, { price: null, ageDays: null, deal: false, lastFailed: true }).html;
    expect(text(html)).toContain('Fare No fare yet Last check failed');
    expect(html).not.toMatch(/\$0|data-fare-price/);
    expect(html).not.toContain('data-fare-deal');
  });
});

describe('TV1c-U3: S3, an upcoming year item with no watch', () => {
  it('draws no opener and exactly the one sentence', () => {
    const { state, html } = block(ITEMS.year, null);
    expect(state).toBe('needsDate');
    expect(html).not.toContain('data-fare-open');
    expect(html).not.toMatch(/<button|<form|<input|<dialog/);
    expect(text(html)).toBe('Fare watching needs a trip with a day or a month.');
    expect(FARE_NEEDS_DATE_SENTENCE).toBe('Fare watching needs a trip with a day or a month.');
  });
});

describe('TV1c-U4: S4, a watched item that cannot be searched (no dead control)', () => {
  it('the block shows the line and Fares, and its dialog holds no form, field or Save, only Turn off', () => {
    for (const item of [ITEMS.year, ITEMS.pending]) {
      const { state, html } = block(item, SUMMARY);
      expect(state).toBe('history');
      expect(html).toContain('data-item-fare=""');
      expect(buttons(html)).toContain('Fares');
      expect(html).not.toMatch(/<form|<input|data-fare-save/);
      expect(html).toMatch(/data-fare-off=""/);
    }
  });
  it('the read-only dialog shows the history and the deals and Turn off, and no form', () => {
    const html = dialog({ editable: false });
    expect(html).toContain('data-fare-history=""');
    expect(html).toContain('data-fare-deals=""');
    expect(text(html)).toContain(`${formatFarePrice(450)}, ${fareDealPhrase('target')}`);
    expect(html).toMatch(/data-fare-off=""/);
    expect(html).not.toMatch(/\[?data-fare-save|<input|<form/);
    expect(text(html)).toContain('Fares are not checked for this trip now.');
  });
  it('negative control: the same detail on a watchable item has the form and Save', () => {
    const html = dialog();
    expect(html).toMatch(/data-fare-save=""/);
    expect(html).toMatch(/<form/);
    expect(html.match(/<input/g)).toHaveLength(3);
  });
});

describe('TV1c-U5: S5, nothing on a pending item without a watch or on any Past item', () => {
  it('a pending item with no watch draws nothing', () => {
    const { state, html } = block(ITEMS.pending, null);
    expect(state).toBe('none');
    expect(html).toBe('');
  });
  it('a Past item draws nothing, watched or not', () => {
    for (const item of [ITEMS.went, ITEMS.ended, ITEMS.undated]) {
      for (const s of [null, SUMMARY]) {
        const { html } = block(item, s);
        expect(html).toBe('');
        expect(html).not.toMatch(/data-fare-open|data-item-fare|Fare watching/);
      }
    }
  });
  it('the page reads no fare data at all for a Past item', () => {
    const page = read('app/travel/[id]/page.tsx');
    expect(page).toMatch(/trip\.tab === 'upcoming'\s*\? loadTripFareSummary\(id\)[\s\S]*?: Promise\.resolve\(undefined\)/);
    expect(page).toMatch(/trip\.tab === 'upcoming'\s*\? loadFareSettings\(fareServerFacts\(\)\)[\s\S]*?: Promise\.resolve\(undefined\)/);
  });
});

describe('TV1c-U6: the dialog talks to the trip route only', () => {
  it('its request path is /api/v1/trips/<id>/fare-watch and names no places route', () => {
    const src = strip(read('components/FareWatchDialog.tsx'));
    expect(src).toContain('const path = `/api/v1/trips/${tripId}/fare-watch`;');
    expect(src).not.toMatch(/places|planId/);
    expect(dialog()).toMatch(/data-fare-dialog="7"/);
  });
  it('asks before turning off, in the trip\'s words, inside the dialog', () => {
    const src = read('components/FareWatchDialog.tsx');
    expect(src).toContain('<span>Turn off and delete this trip&apos;s fare history?</span>');
    expect(strip(src)).not.toMatch(/window\.confirm|(^|[^.\w])confirm\(/);
  });
  it('every history row links to Google Flights in a new tab with noopener', () => {
    const html = dialog();
    const rows = html.match(/data-fare-check="/g) ?? [];
    const links = [...html.matchAll(/<a data-fare-link="" href="([^"]+)" target="_blank" rel="noopener noreferrer"[^>]*>Open in Google Flights<\/a>/g)];
    expect(rows).toHaveLength(2);
    expect(links).toHaveLength(2);
    for (const [, href] of links) expect(href).not.toMatch(/api_key|ZQTV/);
  });
  it('the item name is text, never markup, and never in a label', () => {
    const html = dialog({ name: '<b>ZQTV</b> Lisbon' });
    expect(html).not.toContain('<b>ZQTV</b>');
    expect(html).toContain('&lt;b&gt;ZQTV&lt;/b&gt; Lisbon');
    for (const m of html.matchAll(/(?:aria-label|title)="([^"]*)"/g)) expect(m[1]).not.toMatch(/ZQTV|Lisbon|ATL|HND|\$/);
  });
});

describe('TV1c-U7: no key and no home airports', () => {
  it('no key says so, offers no form, and a watched item keeps Turn off', () => {
    const html = dialog({ configured: false });
    expect(text(html)).toContain('Fare watching is not set up on the server.');
    expect(html).not.toMatch(/<form|<input|data-fare-save/);
    expect(html).toMatch(/data-fare-off=""/);
  });
  it('no home airports says so, offers no form, and a watched item keeps Turn off', () => {
    const html = dialog({ homeAirports: [], initialDetail: null });
    expect(text(html)).toContain('Set your home airports first.');
    expect(html).not.toMatch(/<form|<input|data-fare-save/);
    expect(html).toMatch(/data-fare-off=""/);
  });
  it('an unwatched item with no key has nothing to turn off', () => {
    const html = block(ITEMS.day, null, { configured: false, homeAirports: ['ATL'] }).html;
    expect(text(html)).toContain('Fare watching is not set up on the server.');
    expect(html).not.toContain('data-fare-off');
  });
});

describe('TV1c-U8: the deals card', () => {
  const deals: FareAlertDeal[] = [
    { id: 9, tripId: 12, placeLabel: 'ZQTV Lisbon', kind: 'target', price: 450, daysSince: 0 },
    { id: 8, tripId: 3, placeLabel: 'ZQTV Madrid', kind: 'new_low', price: 300, daysSince: 2 },
  ];
  it('names the newest deal by its item, counts the others and opens that item', () => {
    const html = renderToStaticMarkup(createElement(FareDealsCard, { deals }));
    expect(text(html)).toContain(`ZQTV Lisbon: ${formatFarePrice(450)}, ${fareDealPhrase('target')}`);
    expect(text(html)).toContain('And 1 more.');
    expect([...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1])).toEqual(['/travel/12']);
    expect(text(html)).not.toContain('ZQTV Madrid');
  });
  it('one deal has no "more", and none renders nothing', () => {
    expect(text(renderToStaticMarkup(createElement(FareDealsCard, { deals: deals.slice(1) })))).not.toContain('more');
    expect(renderToStaticMarkup(createElement(FareDealsCard, { deals: deals.slice(1) }))).toContain('href="/travel/3"');
    expect(renderToStaticMarkup(createElement(FareDealsCard, { deals: [] }))).toBe('');
  });
});

describe('TV1c-U9: the item page and the old plan components', () => {
  const page = read('app/travel/[id]/page.tsx');
  it('draws the block only when both fare reads answered, and a failure is a fixed line, not a broken page', () => {
    expect(page).toContain("logFailure('trip fare load failed', err); return undefined;");
    expect(page).toContain("logFailure('fare settings load failed', err); return undefined;");
    expect(page).toMatch(/\{fare !== undefined && fareSettings !== undefined \? \(\s*<FareWatchSummary /);
    expect(page).toContain("const fareState = fare === undefined || fareSettings === undefined ? 'none' : tripFareBlock(trip, today, fare !== null);");
  });
  it('imports no old store and no plan component (TB-S8 preserved)', () => {
    expect(page).not.toMatch(/placePlansStore|placesStore|PlacePlan/);
  });
  // TV1d: the two plan components are gone, so "they import no fare block" becomes "they do not exist" (acceptance #8).
  it('PlacePlanRow and PlacePlans no longer import the fare block', () => {
    for (const f of ['components/PlacePlanRow.tsx', 'components/PlacePlans.tsx']) {
      expect(existsSync(join(WEB, f)), f).toBe(false);
    }
  });
  it('no fare component reads a clock, logs, or injects markup', () => {
    for (const f of ['components/FareWatchSummary.tsx', 'components/FareWatchDialog.tsx', 'components/TripFareLine.tsx', 'components/FareDealsCard.tsx']) {
      expect(strip(read(f))).not.toMatch(/new Date\(|Date\.now|Date\.UTC|console\.|dangerouslySetInnerHTML/);
    }
  });
});
