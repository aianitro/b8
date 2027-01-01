// TR1ag (plan/tasks/TR1ag-trip-cover-photo/SPEC.md, acceptance #7, negative controls #15 to #22) — the cover photo on the
// item page's head and on the /travel list rows, by static render (`renderToStaticMarkup`, the pattern of
// `travelPageUi.test.ts`) and, where a state needs a click, by rendering the stateless piece the head draws in that state
// (`TripCoverControls.tsx`) and scanning the head's source for how it is wired. No browser, no jsdom, no database. The
// route is `app/api/v1/trips/tripCover.test.ts`; the real uploads, the z-order and 390 px are the headless probe's.
//
// EVERYTHING IS FABRICATED: members `ZQ1AG Ann`, items `ZQ1AG …`, made-up ids and versions, no money figure.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { TripDetail, TripSummary } from '@b8/contracts/trips';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }), usePathname: () => '/travel' }));

import TripItemHeader from '@/components/TripItemHeader';
import TripItemsList from '@/components/TripItemsList';
import { CoverFileInput, CoverMenuItems, CoverRemoveConfirm, REMOVE_COVER_QUESTION } from '@/components/TripCoverControls';
import { groupForTab } from './travelPage';

const WEB = fileURLToPath(new URL('../../', import.meta.url));
const read = (f: string) => readFileSync(join(WEB, f), 'utf8');
const strip = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/[^\n]*/g, '$1');
const count = (s: string, needle: string) => s.split(needle).length - 1;

const MEMBERS = [{ id: 1, displayName: 'ZQ1AG Ann', pinColor: 'blue' as const }];
const TODAY = '2030-06-15';

const DETAIL = (coverVersion: number | null): TripDetail => ({
  id: 41, name: 'ZQ1AG Coast', note: null, precision: 'month', start: '2026-04', end: '2026-04',
  periodStart: '2026-04-01', periodEnd: '2026-04-30', periodLabel: 'April 2026', spansTwoYears: false, tab: 'past',
  went: true, needsConfirm: false, places: [{ kind: 'country', code: 'JP' }], cities: [], memberIds: [1],
  estimate: '0.00', actual: '0.00', difference: '0.00', chargeCount: 0, budget: null, budgetDifference: null, coverVersion,
  // TR1aj: the point travels with the photo, null exactly when the version is.
  coverFocus: coverVersion === null ? null : { x: 50, y: 50 },
  lines: [], unplaced: { actual: '0.00', chargeCount: 0 }, charges: [],
});
const header = (coverVersion: number | null) =>
  renderToStaticMarkup(createElement(TripItemHeader, { trip: DETAIL(coverVersion), members: MEMBERS, today: TODAY }));

/** The list row fixture the pre-change markup below was captured from (no money, so no figure is pinned). */
const ROW = (id: number, coverVersion: number | null): TripSummary => ({
  id, name: `ZQ1AG Item ${id}`, note: null, precision: 'month', start: '2019-04', end: '2019-04',
  periodStart: '2019-04-01', periodEnd: '2019-04-30', periodLabel: 'April 2019', spansTwoYears: false, tab: 'past',
  went: true, needsConfirm: false, places: [{ kind: 'country', code: 'JP' }], cities: [], memberIds: [1],
  estimate: '0.00', actual: '0.00', difference: '0.00', chargeCount: 0, budget: null, budgetDifference: null, coverVersion, lineCount: 0,
  coverFocus: coverVersion === null ? null : { x: 50, y: 50 },
});
const list = (rows: TripSummary[]) =>
  renderToStaticMarkup(createElement(TripItemsList, { groups: groupForTab('past', rows), tab: 'past', members: MEMBERS }));
const rowOf = (html: string, id: number) => {
  const at = html.indexOf(`data-trip-id="${id}"`);
  return at < 0 ? '' : html.slice(at, html.indexOf('</li>', at));
};
/** The element (opening tag) carrying `attr`. */
const tagWith = (html: string, attr: string) => html.match(new RegExp(`<[a-z]+[^>]*${attr}[^>]*>`))?.[0] ?? '';

/**
 * `TripItemsList` of `[ROW(41, null)]`, rendered at HEAD 76dc309 BEFORE any TR1ag edit (captured into the scratchpad with
 * the same fixture and pasted here). Negative control #22: a row with no photo is byte for byte what it was.
 */
const PRE_CHANGE_NO_PHOTO_LIST = '<div data-items="past"><ul class="flex flex-col gap-3"><li data-trip-id="41" style="--flip:0" class="min-w-0 rounded-xl border border-gray-200 p-4 hover:bg-gray-50 group-data-[sort=flipped]/sort:[order:var(--flip)]"><div class="flex min-w-0 flex-wrap items-baseline justify-between gap-x-4 gap-y-1"><a data-item-link="41" class="min-w-0 break-words font-medium text-gray-900 hover:text-blue-600" href="/travel/41">ZQ1AG Item 41</a><span class="min-w-0 break-words text-sm text-gray-500">April 2019</span></div><div class="mt-1 flex min-w-0 flex-wrap items-start gap-x-3 gap-y-1"><div data-item-places="" class="min-w-0 break-words text-sm text-gray-600"><p data-item-places-line="">🇯🇵 Japan</p></div><span data-item-members="" class="flex min-w-0 flex-wrap items-center gap-1"><span data-item-member="1" role="img" aria-label="ZQ1AG Ann" title="ZQ1AG Ann" style="background-color:#2563eb" class="inline-block h-3 w-3 shrink-0 rounded-full ring-1 ring-white"></span></span></div></li></ul></div>';

// ─── #15, #16: no photo ────────────────────────────────────────────────────────────────────────

describe('#15: no photo, no hero', () => {
  it('renders no image, no hero and no cover URL', () => {
    const html = header(null);
    expect(html).not.toContain('<img');
    expect(html).not.toContain('data-cover-hero');
    expect(html).not.toContain('data-cover-scrim');
    expect(html).not.toContain('/cover');
  });
  it('draws no image from a null version anywhere in the head source (null, not falsy)', () => {
    const src = strip(read('components/TripItemHeader.tsx'));
    expect(src).toContain('const photo = cover !== null;');
    expect(src).not.toMatch(/coverVersion\s*\?/);
    expect(src).not.toMatch(/cover\s*&&/);
  });
});

describe('#16: no photo, one visible Add cover photo button', () => {
  it('is a button, always drawn, 44 px on a phone', () => {
    const html = header(null);
    expect(count(html, 'data-cover-add=""')).toBe(1);
    const tag = tagWith(html, 'data-cover-add=""');
    expect(tag.startsWith('<button')).toBe(true);
    const cls = tag.match(/class="([^"]*)"/)?.[1] ?? '';
    expect(cls.split(/\s+/)).toContain('min-h-11');
    for (const bad of [/(^|\s)(\w+:)*hidden(\s|$)/, /group-hover:/, /opacity-0/, /(^|\s)sr-only(\s|$)/, /invisible/]) expect(cls).not.toMatch(bad);
    expect(html).toContain('Add cover photo');
  });
});

// ─── #17, #18: photo ───────────────────────────────────────────────────────────────────────────

describe('#17: with a photo, the head sits on it', () => {
  const html = header(7);
  it('has the hero, one image at the versioned URL, object-cover, and the scrim', () => {
    expect(count(html, 'data-cover-hero=""')).toBe(1);
    expect(count(html, '<img')).toBe(1);
    const img = html.match(/<img[^>]*>/)?.[0] ?? '';
    expect(img).toMatch(/src="\/api\/v1\/trips\/41\/cover\?v=7"/);
    expect(img).toMatch(/class="[^"]*object-cover/);
    expect(html).toContain('data-cover-scrim=""');
  });
  it('draws the name inside the hero, in a white-text heading', () => {
    const hero = html.slice(html.indexOf('data-cover-hero'));
    const h1 = hero.match(/<h1 class="([^"]*)"[^>]*>[\s\S]*?<\/h1>/);
    expect(h1?.[0]).toContain('ZQ1AG Coast');
    expect(h1?.[1].split(/\s+/)).toContain('text-white');
    // The dates line and the More button are on the photo too.
    expect(hero).toContain('data-item-dates=""');
    expect(hero).toContain('data-item-more=""');
  });
  it('keeps the photo under the controls: the image layer comes first, takes no pointer, and nothing sets a z-index', () => {
    const at = (needle: string) => html.indexOf(needle);
    expect(at('<img')).toBeLessThan(at('data-item-head'));
    const layer = html.slice(html.lastIndexOf('<div', at('<img')), at('<img'));
    expect(layer).toContain('pointer-events-none');
    expect(layer).toContain('aria-hidden="true"');
    const heroTag = tagWith(html, 'data-cover-hero=""');
    const headTag = tagWith(html, 'data-item-head=""');
    // The banner must not clip: the More menu and the dates popover open below it.
    expect(heroTag).not.toContain('overflow-hidden');
    for (const t of [heroTag, headTag, layer]) expect(t).not.toMatch(/(^|\s)-?z-\d/);
  });
  it('treats the version as a value: a different version gives a different URL', () => {
    expect(header(8)).toContain('/api/v1/trips/41/cover?v=8');
    expect(header(8)).not.toContain('cover?v=7');
  });
});

describe('#18: with a photo, no Add button; the menu offers Replace and Remove', () => {
  it('has no Add button', () => {
    expect(header(7)).not.toContain('data-cover-add');
  });
  it('the menu entries the head draws for a photo read Replace photo and Remove photo', () => {
    const html = renderToStaticMarkup(createElement(CoverMenuItems, { onReplace: () => {}, onRemove: () => {} }));
    expect(html).toMatch(/<button[^>]*role="menuitem"[^>]*>Replace photo<\/button>/);
    expect(html).toMatch(/<button[^>]*role="menuitem"[^>]*>Remove photo<\/button>/);
    const src = strip(read('components/TripItemHeader.tsx'));
    expect(src).toMatch(/\{photo \? <CoverMenuItems /);
  });
});

// ─── #19: Remove confirms ──────────────────────────────────────────────────────────────────────

describe('#19: Remove photo asks first', () => {
  it('the confirmation reads "Remove cover photo?" with Remove and Keep', () => {
    const html = renderToStaticMarkup(createElement(CoverRemoveConfirm, { busy: false, onRemove: () => {}, onKeep: () => {} }));
    expect(REMOVE_COVER_QUESTION).toBe('Remove cover photo?');
    expect(html).toContain('Remove cover photo?');
    expect(html).toMatch(/>Remove<\/button>/);
    expect(html).toMatch(/>Keep<\/button>/);
  });
  it('the menu entry only opens the confirmation; the DELETE is sent from the confirmation alone', () => {
    const src = strip(read('components/TripItemHeader.tsx'));
    // The menu's Remove photo sets the confirming state and calls nothing else that sends.
    const onRemove = src.match(/onRemove=\{\(\) => \{ ([^}]*) \}\} \/>/)?.[1] ?? '';
    expect(onRemove).toContain('setConfirmingCover(true)');
    expect(onRemove).not.toMatch(/removeCover|dropCover|fetch|tripRequest/);
    // The one call of removeCover is inside dropCover, and dropCover is reached only from the confirmation's Remove.
    expect(count(src, 'removeCover(')).toBe(1);
    expect(src).toMatch(/async function dropCover\(\) \{[\s\S]*?await removeCover\(trip\.id\)/);
    expect(count(src, 'dropCover(')).toBe(2);
    expect(src).toMatch(/<CoverRemoveConfirm [^>]*onRemove=\{\(\) => \{ void dropCover\(\); \}\}/);
    // No DELETE to the cover URL anywhere in the head itself.
    expect(src).not.toMatch(/\/cover['`]/);
    // And in the helper, the only DELETE is `removeCover`'s.
    const helper = strip(read('lib/travel/coverPhoto.ts'));
    expect(count(helper, "method: 'DELETE'")).toBe(1);
    expect(helper).toMatch(/export const removeCover = [^;]*method: 'DELETE'/);
  });
});

// ─── #20: file input ───────────────────────────────────────────────────────────────────────────

describe('#20: the file input', () => {
  it('accepts image/* and does not force the camera', () => {
    const html = renderToStaticMarkup(createElement(CoverFileInput, { inputRef: { current: null }, onFile: () => {} }));
    expect(html).toMatch(/<input[^>]*type="file"/);
    expect(html).toContain('accept="image/*"');
    expect(html).not.toContain('capture');
    // The head draws it in both states, so Add and Replace open the same picker.
    expect(header(null)).toMatch(/<input[^>]*type="file"[^>]*accept="image\/\*"/);
    expect(header(7)).toMatch(/<input[^>]*type="file"[^>]*accept="image\/\*"/);
    expect(strip(read('components/TripCoverControls.tsx'))).not.toMatch(/capture/);
  });
});

// ─── #21, #22: the list ────────────────────────────────────────────────────────────────────────

describe('#21: a row with a photo shows a lazy thumbnail; one without shows none', () => {
  const html = list([ROW(41, null), ROW(42, 7)]);
  it('the photo row has exactly one lazy thumbnail at the versioned URL', () => {
    const row = rowOf(html, 42);
    expect(count(row, 'data-cover-thumb=""')).toBe(1);
    expect(count(row, '<img')).toBe(1);
    const img = tagWith(row, 'data-cover-thumb=""');
    expect(img).toContain('loading="lazy"');
    expect(img).toMatch(/src="\/api\/v1\/trips\/42\/cover\?v=7"/);
    // Still the same row: its link and name are there beside the picture.
    expect(row).toContain('href="/travel/42"');
  });
  it('the row without a photo has no thumbnail and no image', () => {
    const row = rowOf(html, 41);
    expect(row).not.toContain('data-cover-thumb');
    expect(row).not.toContain('<img');
    expect(row).not.toContain('/cover');
  });
});

describe('#22: a row with no photo is byte for byte what it was', () => {
  it('equals the markup captured before the change', () => {
    expect(list([ROW(41, null)])).toBe(PRE_CHANGE_NO_PHOTO_LIST);
  });
});
