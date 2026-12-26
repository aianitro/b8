// PL3 — the travel map's zoom rules, pure (PL3-U1 to U3). No DOM, no browser: what the wheel does in
// a real browser is the scratch harness's H1 to H4; here the rule itself is pinned case by case.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { MAX_ZOOM, cityLevel, wheelDecision, type WheelInput } from './zoomRules';

const WEB = fileURLToPath(new URL('../../', import.meta.url));
const strip = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/[^\n]*/g, '$1');

/** What PL3-U1 forbids in the zoom wrapper's code (comments stripped), as a list of problems. */
function zoomSourceProblems(src: string): string[] {
  const code = strip(src);
  const out: string[] = [];
  if (!/import\s*\{[^}]*\bMAX_ZOOM\b[^}]*\}\s*from\s*'@\/lib\/places\/zoomRules'/.test(code)) out.push('MAX_ZOOM not imported from the rules module');
  if (/const\s+MAX_ZOOM\b/.test(code)) out.push('a local const MAX_ZOOM');
  if (/=\s*8\b/.test(code)) out.push('a literal = 8');
  if ((code.match(/\bcityLevel\(/g) ?? []).length < 2) out.push('cityLevel used fewer than twice');
  return out;
}

const QUIET = 100000;
const wheel = (over: Partial<WheelInput>): WheelInput => ({
  deltaX: 0, deltaY: 0, deltaMode: 0, ctrlKey: false, metaKey: false, shiftKey: false, z: 1,
  msSinceWindowScroll: QUIET, msSinceCapture: QUIET, ...over,
});
const at3 = (n: number) => Number(n.toFixed(3));

describe('zoom rules (PL3-U1 to U3)', () => {
  it('PL3-U1: MAX_ZOOM is 32 and the wrapper takes it, and cityLevel, from the rules module', () => {
    expect(MAX_ZOOM).toBe(32);
    const src = readFileSync(join(WEB, 'components/PlacesMapZoom.tsx'), 'utf8');
    expect(zoomSourceProblems(src)).toEqual([]);
    // The scan is not vacuous: the pre-PL3 wrapper's own line is flagged, and so is a missing import.
    const old = `import { cityLevel } from '@/lib/places/zoomRules';\nconst MAX_ZOOM = 8;\ncityLevel(1); cityLevel(2);`;
    expect(zoomSourceProblems(old)).toEqual(['MAX_ZOOM not imported from the rules module', 'a local const MAX_ZOOM', 'a literal = 8']);
    expect(zoomSourceProblems(`import { MAX_ZOOM, cityLevel } from '@/lib/places/zoomRules';\ncityLevel(1); // cityLevel(2)`)).toEqual(['cityLevel used fewer than twice']);
  });

  it('PL3-U2: wheelDecision, case by case', () => {
    const d = (over: Partial<WheelInput>) => { const r = wheelDecision(wheel(over)); return { capture: r.capture, factor: at3(r.factor) }; };
    // a) A wheel up at 1x zooms in by exp(0.25).
    expect(d({ deltaY: -100 })).toEqual({ capture: true, factor: 1.284 });
    // b) A wheel down at 1x, quiet, is the page's.
    expect(d({ deltaY: 100 })).toEqual({ capture: false, factor: 1 });
    // c) ...unless it is the tail of a zoom-out that just reached 1x: swallowed, no zoom.
    expect(d({ deltaY: 100, msSinceCapture: 100 })).toEqual({ capture: true, factor: 1 });
    // d) Zoomed in, a wheel down zooms out.
    expect(d({ deltaY: 100, z: 4 })).toEqual({ capture: true, factor: 0.779 });
    // e) A wheel up at 1x right after the page scrolled is momentum: the page's.
    expect(d({ deltaY: -100, msSinceWindowScroll: 100 }).capture).toBe(false);
    // f) ...but once zoomed the map keeps it.
    expect(d({ deltaY: -100, z: 4, msSinceWindowScroll: 100 })).toEqual({ capture: true, factor: 1.284 });
    // g) ctrl or ⌘ (a pinch) is always the map's, at the pinch rate.
    expect(d({ ctrlKey: true, deltaY: 100, msSinceWindowScroll: 0 })).toEqual({ capture: true, factor: 0.368 });
    expect(d({ metaKey: true, deltaY: 100, msSinceWindowScroll: 0 })).toEqual({ capture: true, factor: 0.368 });
    // h) A mostly horizontal wheel is never the map's.
    expect(d({ deltaX: 120, deltaY: 10, z: 4 })).toEqual({ capture: false, factor: 1 });
    // i) Nor a shifted one.
    expect(d({ shiftKey: true, deltaY: -100 }).capture).toBe(false);
    // j) At the cap a wheel up is still the map's, so the page does not scroll, and zooms no further;
    //    below the cap it zooms as anywhere else, up to the cap and not past it.
    expect(d({ deltaY: -100, z: 32 })).toEqual({ capture: true, factor: 1 });
    expect(d({ deltaY: -100, z: 16 })).toEqual({ capture: true, factor: 1.284 });
    expect(wheelDecision(wheel({ deltaY: -100, z: 31 })).factor * 31).toBeCloseTo(32, 9);
    // k) Line mode: 3 lines are 48 px, so the factor is exp(0.12). The spec writes it as 1.128; the
    //    value is 1.127497, which is 1.127 to three decimals, so it is pinned exactly and within
    //    0.0006 of the spec's figure (see EVIDENCE.md).
    const line = wheelDecision(wheel({ deltaMode: 1, deltaY: -3 }));
    expect(line.capture).toBe(true);
    expect(line.factor).toBeCloseTo(Math.exp(48 * 0.0025), 12);
    expect(Math.abs(line.factor - 1.128)).toBeLessThan(0.0006);
    expect(wheelDecision(wheel({ deltaMode: 0, deltaY: -3 })).factor).toBeCloseTo(Math.exp(3 * 0.0025), 12);
    // l) No movement, no decision.
    expect(d({})).toEqual({ capture: false, factor: 1 });
    // m) A plain wheel's notch is clamped to 100 px; a pinch is not.
    expect(d({ deltaY: -5000, z: 4 })).toEqual({ capture: true, factor: 1.284 });
    const pinch = wheelDecision(wheel({ ctrlKey: true, deltaY: -5000 }));
    expect(pinch.capture).toBe(true);
    expect(Number.isFinite(pinch.factor) && pinch.factor > 1e20).toBe(true);
    expect(pinch.factor).toBeCloseTo(Math.exp(50), -10);
    // n) Pure: the same input twice gives the same output and the input is not changed.
    const input = wheel({ deltaY: -40, z: 2.5, msSinceCapture: 10 });
    const copy = { ...input };
    expect(wheelDecision(input)).toEqual(wheelDecision(input));
    expect(input).toEqual(copy);
  });

  it('PL3-U3: cityLevel by zoom, never throwing', () => {
    const table: [number, number][] = [
      [1, 0], [2, 0], [2.999, 0], [3, 1], [5.999, 1], [6, 2], [11.999, 2], [12, 3], [23.999, 3], [24, 4], [32, 4],
      [NaN, 0], [0, 0], [-1, 0], [-Infinity, 0], [Infinity, 4],
    ];
    for (const [z, level] of table) expect(cityLevel(z), String(z)).toBe(level);
    // The + button's stops: 2, 4, 8, 16, 32 give 0 to 4.
    expect([2, 4, 8, 16, 32].map(cityLevel)).toEqual([0, 1, 2, 3, 4]);
  });
});
