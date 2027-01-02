// TR1aj (plan/tasks/TR1aj-cover-reposition/SPEC.md, acceptance #10, negative controls #29 to #40) — repositioning a travel
// item's cover photo, by static render of the stateless pieces (`CoverBackdrop`, `CoverHero` in both states, `CoverMoveBar`,
// `CoverMenuItems`), the head and the list rows (`renderToStaticMarkup`, as `coverUi.test.ts`), and by scanning the head's
// source for the state flow a static render cannot click through. No browser, no jsdom, no database: the real drag, the
// scroll lock and 390 px are the headless probe's (EVIDENCE.md), the route is `app/api/v1/trips/tripCoverFocus.test.ts`.
//
// NON-DEFAULT POINTS ON PURPOSE. A test that only looked for `object-position` would pass a hard-coded `50% 50%`, so the
// markup cases use {20,80}, {33.33,66.67} and {0,0}.
//
// EVERYTHING IS FABRICATED: members `ZQ1AJ Ann`, items `ZQ1AJ …`, made-up ids and versions, no money figure.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { TripCoverFocus, TripDetail, TripSummary } from '@b8/contracts/trips';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }), usePathname: () => '/travel' }));

import TripItemHeader from '@/components/TripItemHeader';
import TripItemsList from '@/components/TripItemsList';
import { CoverBackdrop, CoverHero, CoverMenuItems, CoverMoveBar, MOVE_HINT } from '@/components/TripCoverControls';
import { groupForTab } from './travelPage';

const WEB = fileURLToPath(new URL('../../', import.meta.url));
const read = (f: string) => readFileSync(join(WEB, f), 'utf8');
const strip = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/[^\n]*/g, '$1');
const count = (s: string, needle: string) => s.split(needle).length - 1;
/** The element (opening tag) carrying `attr`. */
const tagWith = (html: string, attr: string) => html.match(new RegExp(`<[a-z]+[^>]*${attr}[^>]*>`))?.[0] ?? '';
const classOf = (tag: string) => (tag.match(/class="([^"]*)"/)?.[1] ?? '').split(/\s+/);
/** The body of a function declared `async function name(` or `function name(` in `src`, up to its closing brace at column 2. */
const fnBody = (src: string, name: string) => {
  const at = src.search(new RegExp(`(async )?function ${name}\\(`));
  expect(at, name).toBeGreaterThanOrEqual(0);
  return src.slice(at, src.indexOf('\n  }\n', at));
};

const HEADER_SRC = strip(read('components/TripItemHeader.tsx'));
const CONTROLS_SRC = strip(read('components/TripCoverControls.tsx'));
const HELPER_SRC = strip(read('lib/travel/coverPhoto.ts'));

const MEMBERS = [{ id: 1, displayName: 'ZQ1AJ Ann', pinColor: 'blue' as const }];
const TODAY = '2030-06-15';

const DETAIL = (coverVersion: number | null, coverFocus: TripCoverFocus | null): TripDetail => ({
  id: 41, name: 'ZQ1AJ Coast', note: null, precision: 'month', start: '2026-04', end: '2026-04',
  periodStart: '2026-04-01', periodEnd: '2026-04-30', periodLabel: 'April 2026', spansTwoYears: false, tab: 'past',
  went: true, needsConfirm: false, places: [{ kind: 'country', code: 'JP' }], cities: [], memberIds: [1],
  estimate: '0.00', actual: '0.00', difference: '0.00', chargeCount: 0, budget: null, budgetDifference: null, coverVersion, coverFocus, mode: null, departureAirport: null,
  lines: [], unplaced: { actual: '0.00', chargeCount: 0 }, charges: [],
});
const header = (coverVersion: number | null, coverFocus: TripCoverFocus | null) =>
  renderToStaticMarkup(createElement(TripItemHeader, { trip: DETAIL(coverVersion, coverFocus), members: MEMBERS, today: TODAY }));

const ROW = (id: number, coverVersion: number | null, coverFocus: TripCoverFocus | null): TripSummary => ({
  id, name: `ZQ1AG Item ${id}`, note: null, precision: 'month', start: '2019-04', end: '2019-04',
  periodStart: '2019-04-01', periodEnd: '2019-04-30', periodLabel: 'April 2019', spansTwoYears: false, tab: 'past',
  went: true, needsConfirm: false, places: [{ kind: 'country', code: 'JP' }], cities: [], memberIds: [1],
  estimate: '0.00', actual: '0.00', difference: '0.00', chargeCount: 0, budget: null, budgetDifference: null, coverVersion, coverFocus, mode: null, departureAirport: null, lineCount: 0,
});
const list = (rows: TripSummary[]) =>
  renderToStaticMarkup(createElement(TripItemsList, { groups: groupForTab('past', rows), tab: 'past', members: [{ id: 1, displayName: 'ZQ1AG Ann', pinColor: 'blue' as const }] }));
const rowOf = (html: string, id: number) => {
  const at = html.indexOf(`data-trip-id="${id}"`);
  return at < 0 ? '' : html.slice(at, html.indexOf('</li>', at));
};

/**
 * The same pre-TR1ag no-photo row `coverUi.test.ts` pins (#22 there), copied verbatim: TR1aj must not add a style, a slot or
 * a class to a row without a photo.
 */
const PRE_CHANGE_NO_PHOTO_LIST = '<div data-items="past"><ul class="flex flex-col gap-3"><li data-trip-id="41" style="--flip:0" class="min-w-0 rounded-xl border border-gray-200 p-4 hover:bg-gray-50 group-data-[sort=flipped]/sort:[order:var(--flip)]"><div class="flex min-w-0 items-start gap-3"><div class="min-w-0 flex-1 sm:flex sm:items-baseline sm:gap-4"><span data-item-period="" class="block min-w-0 break-words text-sm text-gray-500 sm:w-40 sm:shrink-0">April 2019</span><div class="min-w-0 flex-1"><a data-item-link="41" class="min-w-0 break-words font-medium text-gray-900 hover:text-blue-600" href="/travel/41">ZQ1AG Item 41</a><div data-item-places="" class="min-w-0 break-words mt-1 text-sm text-gray-600"><p data-item-places-line="">🇯🇵 Japan</p></div></div></div><span data-item-members="" class="flex min-w-0 flex-wrap mt-1 max-w-[5rem] shrink-0 items-center justify-end gap-1"><span data-item-member="1" role="img" aria-label="ZQ1AG Ann" title="ZQ1AG Ann" style="background-color:#2563eb;color:#ffffff" class="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold leading-none ring-1 ring-white">Z</span></span></div></li></ul></div>';

const hero = (moving: boolean, focus: TripCoverFocus = { x: 20, y: 80 }) =>
  renderToStaticMarkup(createElement(CoverHero, { tripId: 41, version: 7, focus, moving, onSave: () => {}, onCancel: () => {} },
    createElement('h1', { className: 'text-white' }, createElement('a', { href: '/travel/41' }, 'ZQ1AJ Coast'))));

// ─── #29, #30: the stored point is drawn ───────────────────────────────────────────────────────

describe('#29: the hero uses the stored point', () => {
  it('CoverBackdrop keeps the versioned URL (no point in it), object-cover, and sets object-position', () => {
    const html = renderToStaticMarkup(createElement(CoverBackdrop, { tripId: 41, version: 7, focus: { x: 20, y: 80 } }));
    const img = html.match(/<img[^>]*>/)?.[0] ?? '';
    expect(img).toMatch(/src="\/api\/v1\/trips\/41\/cover\?v=7"/);
    expect(img).toContain('style="object-position:20% 80%"');
    expect(classOf(img)).toContain('object-cover');
  });
  it('a 0 axis is drawn, not dropped', () => {
    const html = renderToStaticMarkup(createElement(CoverBackdrop, { tripId: 41, version: 7, focus: { x: 0, y: 0 } }));
    expect(html).toContain('style="object-position:0% 0%"');
  });
  it('the head draws the item\'s own point, with the unchanged URL', () => {
    const html = header(7, { x: 20, y: 80 });
    expect(count(html, '<img')).toBe(1);
    const img = html.match(/<img[^>]*>/)?.[0] ?? '';
    expect(img).toMatch(/src="\/api\/v1\/trips\/41\/cover\?v=7"/);
    expect(img).toContain('object-position:20% 80%');
    expect(header(7, { x: 50, y: 50 })).toContain('object-position:50% 50%');
  });
});

describe('#30: list rows draw no thumbnail (owner 2027-01-01, supersedes TR1aj D2)', () => {
  it('a photo row with a focal point has no image', () => {
    const html = list([ROW(41, null, null), ROW(42, 7, { x: 33.33, y: 66.67 })]);
    const row = rowOf(html, 42);
    expect(row).not.toContain('data-cover-thumb');
    expect(row).not.toContain('object-position');
  });
  it('a row with no photo is byte for byte the TR1ag-pinned row', () => {
    expect(list([ROW(41, null, null)])).toBe(PRE_CHANGE_NO_PHOTO_LIST);
  });
});

// ─── #31: the menu entry ───────────────────────────────────────────────────────────────────────

describe('#31: Reposition photo only with a photo', () => {
  it('sits between Replace and Remove as a 44 px menuitem button', () => {
    const html = renderToStaticMarkup(createElement(CoverMenuItems, { onReplace: () => {}, onReposition: () => {}, onRemove: () => {} }));
    const tag = tagWith(html, 'data-cover-reposition=""');
    expect(tag.startsWith('<button')).toBe(true);
    expect(tag).toContain('role="menuitem"');
    expect(classOf(tag)).toContain('min-h-11');
    expect(html).toMatch(/data-cover-reposition=""[^>]*>Reposition photo<\/button>/);
    const at = (n: string) => html.indexOf(n);
    expect(at('Replace photo')).toBeLessThan(at('Reposition photo'));
    expect(at('Reposition photo')).toBeLessThan(at('Remove photo'));
  });
  it('the head passes it only in the photo branch of the menu', () => {
    expect(HEADER_SRC).toMatch(/\{photo \? <CoverMenuItems [^\n]*onReposition=\{startMove\}/);
    expect(count(HEADER_SRC, '<CoverMenuItems')).toBe(1);
  });
  it('a head with no photo has no reposition entry and no "Reposition" text', () => {
    const html = header(null, null);
    expect(html).not.toContain('data-cover-reposition');
    expect(html).not.toContain('Reposition');
  });
});

// ─── #32 to #34: move mode markup ──────────────────────────────────────────────────────────────

describe('#32: the move-mode bar', () => {
  const html = renderToStaticMarkup(createElement(CoverMoveBar, { saving: false, onSave: () => {}, onCancel: () => {} }));
  it('shows the hint and a Save and a Cancel button, each 44 px on a phone and always visible', () => {
    expect(MOVE_HINT).toBe('Drag to move the photo');
    expect(html).toContain('Drag to move the photo');
    expect(html).toContain('data-cover-move=""');
    for (const attr of ['data-cover-save=""', 'data-cover-cancel=""']) {
      const tag = tagWith(html, attr);
      expect(tag.startsWith('<button'), attr).toBe(true);
      const cls = classOf(tag);
      expect(cls).toContain('min-h-11');
      for (const c of cls) expect(c).not.toMatch(/(^|:)hidden$|group-hover:|opacity-0|invisible/);
    }
    expect(html).toMatch(/data-cover-save=""[^>]*>Save<\/button>/);
    expect(html).toMatch(/data-cover-cancel=""[^>]*>Cancel<\/button>/);
  });
  it('the hero in move mode draws the bar; out of it, not', () => {
    expect(hero(true)).toContain('data-cover-move=""');
    expect(hero(true)).toContain(MOVE_HINT);
    expect(hero(false)).not.toContain('data-cover-move');
    expect(hero(false)).not.toContain(MOVE_HINT);
  });
});

describe('#33: the touch lock is on the banner, only while moving', () => {
  it('moving: touch-none on the banner element itself', () => {
    const tag = tagWith(hero(true), 'data-cover-hero=""');
    expect(classOf(tag)).toContain('touch-none');
  });
  it('not moving: no touch-none, no touch-action and no grab cursor anywhere in the banner', () => {
    const html = hero(false);
    for (const bad of ['touch-none', 'touch-action', 'cursor-grab']) expect(html).not.toContain(bad);
    // And it is exactly TR1ag's banner element: same classes, no tabindex, no role.
    const tag = tagWith(html, 'data-cover-hero=""');
    expect(tag).toBe('<div data-cover-hero="" class="relative mt-2 flex min-h-48 min-w-0 flex-col justify-end rounded-xl bg-gray-800 sm:min-h-64">');
  });
  it('the head as rendered (not moving), a no-photo head and every list row carry no touch-none', () => {
    expect(header(7, { x: 20, y: 80 })).not.toContain('touch-none');
    expect(header(null, null)).not.toContain('touch-none');
    const rows = list([ROW(41, null, null), ROW(42, 7, { x: 0, y: 100 })]);
    expect(rows).not.toContain('touch-none');
    expect(rows).not.toContain('touch-action');
  });
  it('nothing outside the banner is locked: no global touch-action or overscroll rule in the sources', () => {
    for (const src of [HEADER_SRC, CONTROLS_SRC]) {
      expect(src).not.toMatch(/document\.body\.style|overscroll/);
      expect(src).not.toMatch(/touchAction/);
    }
  });
});

describe('#34: the content is inert while moving', () => {
  it('moving: the content layer is inert and takes no pointer; Save and Cancel are outside it', () => {
    const html = hero(true);
    const head = tagWith(html, 'data-item-head=""');
    expect(head).toMatch(/\sinert=""/);
    expect(classOf(head)).toContain('pointer-events-none');
    // The layer closes before the bar opens: the bar is its sibling, not its child.
    const headStart = html.indexOf('data-item-head=""');
    const headEnd = html.indexOf('</div>', html.indexOf('</h1>', headStart));
    expect(html.indexOf('data-cover-move=""')).toBeGreaterThan(headEnd);
    expect(html.slice(headStart, headEnd)).not.toContain('data-cover-save');
    expect(html.slice(headStart, headEnd)).not.toContain('data-cover-cancel');
  });
  it('not moving: the content layer is neither inert nor pointer-less (inline editing on the photo keeps working)', () => {
    for (const html of [hero(false), header(7, { x: 20, y: 80 })]) {
      const head = tagWith(html, 'data-item-head=""');
      expect(head).not.toContain('inert');
      expect(classOf(head)).not.toContain('pointer-events-none');
    }
  });
});

// ─── #35 to #40: the state flow, by source ─────────────────────────────────────────────────────

describe('#35: pointer events with capture, attached only while moving', () => {
  it('the head handles pointer down, move, up and cancel and captures the pointer', () => {
    for (const h of ['onPointerDown', 'onPointerMove', 'onPointerUp', 'onPointerCancel']) expect(HEADER_SRC).toContain(`${h}:`);
    expect(HEADER_SRC).toContain('setPointerCapture(e.pointerId)');
    for (const src of [HEADER_SRC, CONTROLS_SRC]) expect(src).not.toMatch(/onMouse(Down|Move|Up)|onTouch(Start|Move|End)/);
  });
  it('the move recomputes from the pointer-down point and the total delta', () => {
    expect(HEADER_SRC).toMatch(/dragFocus\(s\.from, \{ x: e\.clientX - s\.x, y: e\.clientY - s\.y \}, s\.overflow\)/);
  });
  it('pointer cancel only stops the drag: it restores nothing', () => {
    const cancel = HEADER_SRC.match(/onPointerCancel: \(e\) => \{([^\n]*)\},/)?.[1] ?? '';
    expect(cancel).toContain('dragStart.current = null');
    expect(cancel).not.toMatch(/setPoint|setMoving|cancelMove/);
  });
  it('the banner spreads the handlers only in move mode', () => {
    expect(CONTROLS_SRC).toMatch(/const live = moving\s*\?\s*\{ \.\.\.drag,/);
    expect(CONTROLS_SRC).toMatch(/data-cover-hero="" \{\.\.\.live\}/);
  });
});

describe('#36: Escape and Cancel restore and send nothing', () => {
  const cancelMove = fnBody(HEADER_SRC, 'cancelMove');
  it('cancelMove leaves move mode and sends no request', () => {
    expect(cancelMove).toContain('setMoving(false)');
    expect(cancelMove).not.toMatch(/saveCoverFocus|fetch|tripRequest|PATCH|setWritten/);
  });
  it('Escape and the Cancel button both go through cancelMove', () => {
    expect(HEADER_SRC).toMatch(/if \(e\.key === 'Escape'\) \{ cancelMove\(\); return; \}/);
    expect(HEADER_SRC).toMatch(/onCancel=\{cancelMove\}/);
  });
  it('the point shown while not moving is the stored one, so leaving move mode shows it again', () => {
    expect(HEADER_SRC).toMatch(/focus=\{moving \? point : stored \?\? DEFAULT_FOCUS\}/);
  });
  it('the focus write is called from Save only', () => {
    expect(count(HEADER_SRC, 'saveCoverFocus(')).toBe(1);
    expect(fnBody(HEADER_SRC, 'saveMove')).toContain('await saveCoverFocus(trip.id, point)');
    expect(count(HEADER_SRC, 'saveMove(')).toBe(2);
    expect(HEADER_SRC).toMatch(/onSave=\{\(\) => \{ void saveMove\(\); \}\}/);
  });
});

describe('#37: Save sends one PATCH, and only when the point changed', () => {
  it('the helper PATCHes the cover URL with exactly x and y, and has no cache or image path', () => {
    const helper = HELPER_SRC.slice(HELPER_SRC.indexOf('export async function saveCoverFocus'));
    expect(helper).toContain("method: 'PATCH'");
    expect(helper).toContain('fetch(`/api/v1/trips/${tripId}/cover`');
    expect(helper).toContain('body: JSON.stringify({ x: point.x, y: point.y })');
    expect(helper).not.toMatch(/cache:|coverUrl|\?v=|new Image|reload/);
    expect(count(HELPER_SRC, "method: 'PATCH'")).toBe(1);
  });
  it('an unchanged point returns to normal mode before any request', () => {
    const save = fnBody(HEADER_SRC, 'saveMove');
    const guard = save.indexOf('sameFocus(point, stored)');
    expect(guard).toBeGreaterThan(0);
    expect(guard).toBeLessThan(save.indexOf('saveCoverFocus('));
    expect(save).toMatch(/if \(stored !== null && sameFocus\(point, stored\)\) \{ cancelMove\(\); return; \}/);
  });
});

describe('#38: a failed Save keeps move mode and the dragged point', () => {
  const save = fnBody(HEADER_SRC, 'saveMove');
  const failure = save.slice(save.indexOf('catch (e)'), save.indexOf('finally'));
  it('the failure path sets one sentence and neither leaves move mode nor replaces the stored point', () => {
    expect(failure).toContain('setCoverError(');
    expect(failure).not.toMatch(/setMoving|setWritten|setPoint|cancelMove/);
    // Success is the only path that stores the answer and leaves move mode.
    const success = save.slice(save.indexOf('try {'), save.indexOf('catch (e)'));
    expect(success).toMatch(/setWritten\(\{ v: cover, focus \}\)[\s\S]*setMoving\(false\)/);
  });
  it('the sentence is shown in a role="alert" element marked data-cover-error', () => {
    expect(HEADER_SRC).toMatch(/<p data-cover-error="" role="alert"[^>]*>\{coverError\}<\/p>/);
  });
});

describe('#39: replace resets, remove drops, and a stale point cannot come back', () => {
  it('an upload holds the default point beside the new version; a removal holds null', () => {
    expect(fnBody(HEADER_SRC, 'storeCover')).toMatch(/setWritten\(\{ v, focus: v === null \? null : DEFAULT_FOCUS \}\)/);
    expect(fnBody(HEADER_SRC, 'dropCover')).toContain('setWritten({ v: null, focus: null })');
  });
  it('the held point is read before the item\'s own, and released only when the props carry that version (and point)', () => {
    expect(HEADER_SRC).toContain('const stored = written !== null ? written.focus : shown.coverFocus;');
    expect(HEADER_SRC).toMatch(/if \(written !== null && trip\.coverVersion === written\.v && heldPointCaughtUp\(trip\.coverFocus, written\.focus\)\) setWritten\(null\);/);
  });
});

describe('#40: keyboard reachable', () => {
  it('the moving banner is focusable, named by the position, and the not-moving one is not', () => {
    const tag = tagWith(hero(true, { x: 33.33, y: 0 }), 'data-cover-hero=""');
    expect(tag).toContain('tabindex="0"');
    expect(tag).toMatch(/aria-label="Photo position 33\.33% 0%\.[^"]*arrow keys[^"]*"/);
    expect(tagWith(hero(false), 'data-cover-hero=""')).not.toMatch(/tabindex|aria-label/);
  });
  it('arrows go through nudgeFocus, and preventDefault runs only for a key it claimed', () => {
    const onKey = HEADER_SRC.slice(HEADER_SRC.indexOf('onKeyDown: (e) => {'), HEADER_SRC.indexOf('\n    },', HEADER_SRC.indexOf('onKeyDown: (e) => {')));
    expect(onKey).toContain('nudgeFocus(point, e.key, measure())');
    expect(onKey.indexOf('if (next === null) return;')).toBeLessThan(onKey.indexOf('e.preventDefault()'));
    // Escape is handled (cancel) without preventDefault; Tab and Enter return before it through the null check.
    expect(onKey.indexOf("if (e.key === 'Escape') { cancelMove(); return; }")).toBeLessThan(onKey.indexOf('e.preventDefault()'));
    expect(count(onKey, 'preventDefault')).toBe(1);
  });
  it('entering move mode focuses the banner', () => {
    expect(fnBody(HEADER_SRC, 'startMove')).toContain('requestAnimationFrame(() => hero.current?.focus())');
  });
});
