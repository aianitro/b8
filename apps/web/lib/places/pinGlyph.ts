// Place pins (owner 2026-12-29) — the slices of a place's one glyph. Pure: the members at a place in,
// one slice each out, in row order (member id ascending). A dot is cut into equal pie slices clockwise
// from twelve o'clock; a park's fir tree into horizontal bands, top to bottom (owner 2026-12-30: vertical
// stripes gave the middle member the tip, the trunk and the widest part, so a park everyone went to read as
// that one colour). The crown narrows to its tip, so the bands are cut for equal crown AREA, not equal height:
// the top band is taller, the bottom one is short and also takes the trunk. With one member there is nothing
// to cut, so `clip` is null and the whole glyph is theirs.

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

/** The park fir tree in a 24x33 viewBox, shared by the map pins and the trip page's places list. */
export const PIN_TREE_PATH = 'M12 1l6 9h-3l5 7h-3l5 8h-8.5v6h-3v-6H2l5-8H4l5-7H6z';

// The tree's crown in its 24x33 viewBox: tip at y 1, widest at y 25, trunk below to 31 (PIN_TREE_PATH).
const CROWN_TOP = 1;
const CROWN_BASE = 25;
const TREE_VIEW_H = 33;

/** The y where band `j` of `k` starts: a triangle's area above y grows with the square of its depth. */
function bandEdge(j: number, k: number): number {
  if (j <= 0) return 0;
  if (j >= k) return TREE_VIEW_H;
  return Number((CROWN_TOP + (CROWN_BASE - CROWN_TOP) * Math.sqrt(j / k)).toFixed(2));
}

/** Band `i` of `k` across the 24-unit-wide tree, top to bottom, each an equal share of the crown. */
export function band(i: number, k: number): string {
  return `M0 ${bandEdge(i, k)}H24V${bandEdge(i + 1, k)}H0Z`;
}

/** One slice per part, in the order given: pie wedges of the 24-unit dot, or bands of the 24x33 tree. */
export function glyphSlices(parts: readonly GlyphPart[], tree: boolean): GlyphSlice[] {
  const k = parts.length;
  if (k < 2) return parts.map((p) => ({ ...p, clip: null }));
  return parts.map((p, i) => ({ ...p, clip: tree ? band(i, k) : wedge(i, k, 12, 12, 24) }));
}
