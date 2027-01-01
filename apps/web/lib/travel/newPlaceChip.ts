// Travel (TR1ae follow-up, owner 2026-12-31): the colours of a first-time place chip. Pure, no React.

import { PIN_PALETTE, type PinColor } from '@b8/contracts/places';

/** Member pin colours by id, as the page already holds them (TR1ae follow-up: the mark wears them). */
export type NewPlaceColors = ReadonlyMap<number, PinColor>;

/** The chip's style: a soft wash of the colours, not a solid fill (owner 2027-01-01: the solid chip read as bulky). */
export interface NewPlaceChipStyle { background: string; color: string; boxShadow: string }

/** Hex + alpha byte: the wash behind the text, and the hairline ring around it. */
const WASH = '1f';
const RING = '4d';
/** Bands of a shared chip are a touch stronger, so each member's colour still reads beside the next. */
const BAND = '38';
/** Text and ring of a chip shared by two or more members: slate-700 on the bands, a slate hairline. */
const SHARED_INK = '#334155';
const SHARED_RING = '#0f172a1f';

/**
 * The chip's colours: the pin colour of each member the place is new for, in ascending member order. One member gives a
 * light wash of that colour with the colour itself as text and a hairline ring; two or more split the wash into equal
 * vertical bands, left to right (hard stops, no blend), with slate text. No known colour falls back to emerald.
 */
export function newPlaceChipStyle(memberIds: readonly number[] | undefined, colors: NewPlaceColors | undefined): NewPlaceChipStyle {
  const hexes = [...(memberIds ?? [])].sort((a, b) => a - b)
    .map((id) => PIN_PALETTE.find((c) => c.key === colors?.get(id))?.hex)
    .filter((h): h is string => h !== undefined);
  if (hexes.length <= 1) {
    const hex = hexes[0] ?? '#047857';
    return { background: `${hex}${WASH}`, color: hex, boxShadow: `inset 0 0 0 1px ${hex}${RING}` };
  }
  const step = 100 / hexes.length;
  const stops = hexes.map((h, i) => `${h}${BAND} ${+(i * step).toFixed(2)}% ${+((i + 1) * step).toFixed(2)}%`).join(', ');
  return { background: `linear-gradient(to right, ${stops})`, color: SHARED_INK, boxShadow: `inset 0 0 0 1px ${SHARED_RING}` };
}
