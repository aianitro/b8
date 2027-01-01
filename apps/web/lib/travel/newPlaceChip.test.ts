// The first-time chip wears the pin colours of the members a place is new for (owner 2026-12-31): one member fills it,
// two split it into vertical halves, no known colour keeps the old emerald.
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { NewPlaceTag } from '@/components/TripPlaceAdder';
import { newPlaceChipStyle } from './newPlaceChip';
import type { PinColor } from '@b8/contracts/places';

const colors = new Map<number, PinColor>([[1, 'blue'], [2, 'pink'], [3, 'teal']]);

describe('NPC: the new-place chip colours', () => {
  it('fills with one member colour', () => {
    expect(newPlaceChipStyle([2], colors).background).toBe('#db2777');
  });
  it('splits two members into vertical halves, ascending member order', () => {
    expect(newPlaceChipStyle([2, 1], colors).background).toBe('linear-gradient(to right, #2563eb 0% 50%, #db2777 50% 100%)');
  });
  it('splits three members into thirds', () => {
    expect(newPlaceChipStyle([1, 2, 3], colors).background).toBe('linear-gradient(to right, #2563eb 0% 33.33%, #db2777 33.33% 66.67%, #0f766e 66.67% 100%)');
  });
  it('falls back to emerald with no known colour', () => {
    expect(newPlaceChipStyle([9], colors).background).toBe('#047857');
    expect(newPlaceChipStyle(undefined, undefined).background).toBe('#047857');
  });
  it('renders the text directly inside the span, white on the colour', () => {
    const html = renderToStaticMarkup(createElement(NewPlaceTag, { identity: 'state:VT', text: 'New', memberIds: [1, 2], colors }));
    expect(html).toMatch(/^<span data-new-place="state:VT" style="background:linear-gradient\(to right, #2563eb 0% 50%, #db2777 50% 100%\);color:#ffffff" class="[^"]*rounded-full[^"]*">New<\/span>$/);
  });
});
