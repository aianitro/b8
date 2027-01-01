// Travel (TR1ae follow-up, owner 2026-12-31): the colours of a first-time place chip. Pure, no React.

import { PIN_PALETTE, type PinColor } from '@b8/contracts/places';

/** Member pin colours by id, as the page already holds them (TR1ae follow-up: the mark wears them). */
export type NewPlaceColors = ReadonlyMap<number, PinColor>;

/**
 * The chip's background: the pin colour of each member the place is new for, in ascending member order. One member fills
 * the chip; two or more split it into equal vertical bands, left to right (hard stops, no blend). No known colour falls
 * back to the old emerald.
 */
export function newPlaceChipStyle(memberIds: readonly number[] | undefined, colors: NewPlaceColors | undefined): { background: string; color: string } {
  const hexes = [...(memberIds ?? [])].sort((a, b) => a - b)
    .map((id) => PIN_PALETTE.find((c) => c.key === colors?.get(id))?.hex)
    .filter((h): h is string => h !== undefined);
  if (hexes.length === 0) return { background: '#047857', color: '#ffffff' };
  if (hexes.length === 1) return { background: hexes[0], color: '#ffffff' };
  const step = 100 / hexes.length;
  const stops = hexes.map((h, i) => `${h} ${+(i * step).toFixed(2)}% ${+((i + 1) * step).toFixed(2)}%`).join(', ');
  return { background: `linear-gradient(to right, ${stops})`, color: '#ffffff' };
}
