// The first-time chip wears the pin colours of the members a place is new for (owner 2026-12-31) as a soft wash (owner
// 2027-01-01): one member washes it in their colour with that colour as text, two split the wash into vertical halves,
// no known colour keeps emerald.
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { NewPlaceTag } from '@/components/TripPlaceAdder';
import { newPlaceChipStyle } from './newPlaceChip';
import type { PinColor } from '@b8/contracts/places';

const colors = new Map<number, PinColor>([[1, 'blue'], [2, 'pink'], [3, 'teal']]);

describe('NPC: the new-place chip colours', () => {
  it('washes with one member colour, text and ring in that colour', () => {
    expect(newPlaceChipStyle([2], colors)).toEqual({ background: '#db27771f', color: '#db2777', boxShadow: 'inset 0 0 0 1px #db27774d' });
  });
  it('splits two members into vertical halves, ascending member order', () => {
    expect(newPlaceChipStyle([2, 1], colors).background).toBe('linear-gradient(to right, #2563eb38 0% 50%, #db277738 50% 100%)');
    expect(newPlaceChipStyle([2, 1], colors).color).toBe('#334155');
  });
  it('splits three members into thirds', () => {
    expect(newPlaceChipStyle([1, 2, 3], colors).background).toBe('linear-gradient(to right, #2563eb38 0% 33.33%, #db277738 33.33% 66.67%, #0f766e38 66.67% 100%)');
  });
  it('falls back to emerald with no known colour', () => {
    expect(newPlaceChipStyle([9], colors).background).toBe('#0478571f');
    expect(newPlaceChipStyle(undefined, undefined).color).toBe('#047857');
  });
  it('renders the text directly inside the span, on the wash', () => {
    const html = renderToStaticMarkup(createElement(NewPlaceTag, { identity: 'state:VT', text: 'New', memberIds: [1, 2], colors }));
    expect(html).toMatch(/^<span data-new-place="state:VT" style="background:linear-gradient\(to right, #2563eb38 0% 50%, #db277738 50% 100%\);color:#334155;box-shadow:inset 0 0 0 1px #0f172a1f" class="[^"]*rounded-full[^"]*">New<\/span>$/);
  });
});
