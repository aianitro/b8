// Place pins (owner 2026-12-29) — the slices of a place's one glyph. Pure: the members at a place in,
// one slice each out, in row order (member id ascending). A dot is cut into equal pie slices clockwise
// from twelve o'clock; a park's fir tree into equal vertical stripes, left to right, so every member
// keeps a share of the crown and the trunk. With one member there is nothing to cut, so `clip` is null
// and the whole glyph is theirs.

export interface GlyphPart {
  hex: string;
  planned: boolean;
}

export interface GlyphSlice extends GlyphPart {
  /** The wedge path that clips this member's share of the glyph, or null when the member is alone. */
  clip: string | null;
}

/** The wedge of slice `i` of `k`, from (cx, cy) out to `r`, clockwise from twelve o'clock. */
export function wedge(i: number, k: number, cx: number, cy: number, r: number): string {
  const at = (t: number) => {
    const a = -Math.PI / 2 + (2 * Math.PI * t) / k;
    return `${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`;
  };
  return `M${cx} ${cy}L${at(i)}A${r} ${r} 0 ${k < 2 ? 1 : 0} 1 ${at(i + 1)}Z`;
}

/** Stripe `i` of `k` across a 24-unit-wide viewBox, `h` units tall. */
export function stripe(i: number, k: number, h: number): string {
  const x0 = Number(((24 * i) / k).toFixed(2));
  const x1 = Number(((24 * (i + 1)) / k).toFixed(2));
  return `M${x0} 0H${x1}V${h}H${x0}Z`;
}

/** One slice per part, in the order given: pie wedges of the 24-unit dot, or stripes of the 24x33 tree. */
export function glyphSlices(parts: readonly GlyphPart[], tree: boolean): GlyphSlice[] {
  const k = parts.length;
  if (k < 2) return parts.map((p) => ({ ...p, clip: null }));
  return parts.map((p, i) => ({ ...p, clip: tree ? stripe(i, k, 33) : wedge(i, k, 12, 12, 24) }));
}
