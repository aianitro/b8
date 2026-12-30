// Places (PL3) — where city labels may go, pure. Shared by the generator, which thins the bundled
// cities into four levels so no two labels of a level overlap (SPEC-PL3 D7, D9), and by the map
// component, which moves or omits a label that would sit under a pin the page actually draws (D10).
//
// ONE BOX MODEL, IN SCREEN PIXELS. A city is a 4 px dot with its name to the right in 11 px text; dot
// and text are a fixed size on screen at every zoom (counter-scaled by `--map-z`), while the distance
// between two cities grows with the zoom. So whether two labels collide depends only on the zoom,
// and the model is written at the worst width the map is shown at: the phone, where the map is about
// 345 px across, 0.36 px per map unit at 1x. The label box is `8 + 6 * name.length` px wide (the dot,
// a gap and about 6 px a character), 14 px tall, its left edge 4 px left of the dot's centre and
// vertically centred on the dot; every box is padded by 3 px on each side. Because the boxes stay
// fixed while the distances grow, two labels clear of each other at a zoom stay clear at every deeper
// zoom, so a level needs checking at its own threshold only.
//
// A PIN ROW is a fixed screen size too: n pins `PIN_STEP_PX` apart, `PIN_PX` wide, standing up to 22 px
// above the place, padded by 3 px; its footprint runs from the anchor minus 26 px to plus 4 px
// vertically. Since 2026-12-29 a place draws one 12 px glyph whatever n is, so for place rows this box
// is wider than what is drawn: labels keep a little more room than they need, never less. The row's clamping at the map's edge is ignored, on purpose.
//
// Erasable-syntax TypeScript with no runtime import, so the generator (`scripts/buildPlacesMap.mjs`)
// can load it with Node's type stripping, as it loads `projection.ts`. The zoom thresholds and the
// pin sizes are therefore passed in, not imported.

/** Screen pixels per map unit at 1x on the narrowest map (a phone), the collision basis (D9). */
export const CITY_PX_PER_UNIT = 0.36;
const LABEL_BASE_PX = 8;
const LABEL_CHAR_PX = 6;
const LABEL_HEIGHT_PX = 14;
const LABEL_LEFT_PX = 4;
const PAD_PX = 3;
const ROW_ABOVE_PX = 26;
const ROW_BELOW_PX = 4;

/** A box in screen pixels at some zoom: [left, top, right, bottom]. */
export type ScreenBox = [number, number, number, number];

/** One city as the generator writes it: name, map x, map y (hundredths), level 1 to 4, importance. */
export type CityTuple = readonly [name: string, x: number, y: number, level: 1 | 2 | 3 | 4, importance: number];

/** The padded label box (dot included) of a city at (x, y) map units, at zoom `z`. */
export function labelBox(x: number, y: number, name: string, z: number): ScreenBox {
  const s = CITY_PX_PER_UNIT * z;
  const left = x * s - LABEL_LEFT_PX;
  const top = y * s - LABEL_HEIGHT_PX / 2;
  return [left - PAD_PX, top - PAD_PX, left + LABEL_BASE_PX + LABEL_CHAR_PX * name.length + PAD_PX, top + LABEL_HEIGHT_PX + PAD_PX];
}

/** The padded footprint of a row of `n` pins anchored at (x, y) map units, at zoom `z` (D10). */
export function pinRowBox(x: number, y: number, n: number, z: number, pinPx: number, stepPx: number): ScreenBox {
  const s = CITY_PX_PER_UNIT * z;
  const half = ((n - 1) * stepPx + pinPx) / 2;
  return [x * s - half - PAD_PX, y * s - ROW_ABOVE_PX, x * s + half + PAD_PX, y * s + ROW_BELOW_PX];
}

/** Whether two boxes overlap by any area; boxes that only touch along an edge do not. */
export function boxesHit(a: ScreenBox, b: ScreenBox): boolean {
  return a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
}

/** A city before placing: its position, its name and the earliest level its importance rank allows. */
export interface CityCandidate {
  name: string;
  x: number;
  y: number;
  minLevel: 1 | 2 | 3 | 4;
}

/**
 * The generator's thinning (D7, D9). Candidates arrive in descending importance; each takes the
 * earliest level at or after its minimum at which its label clears every city already placed, where
 * two cities are compared at the threshold of the LATER of their two levels (the first zoom at which
 * both are shown). A city that fits no level is dropped. `zooms` is the threshold per level, 1 first.
 */
export function placeCities<C extends CityCandidate>(candidates: readonly C[], zooms: readonly number[]): (C & { level: 1 | 2 | 3 | 4 })[] {
  const placed: (C & { level: 1 | 2 | 3 | 4 })[] = [];
  // The boxes of the placed cities at each level's zoom, kept so each comparison is two box tests.
  const boxesAt: ScreenBox[][] = zooms.map(() => []);
  for (const c of candidates) {
    for (let level = c.minLevel; level <= 4; level++) {
      const clear = placed.every((p, i) => {
        const at = Math.max(level, p.level) - 1;
        return !boxesHit(labelBox(c.x, c.y, c.name, zooms[at]), boxesAt[at][i]);
      });
      if (!clear) continue;
      placed.push({ ...c, level: level as 1 | 2 | 3 | 4 });
      zooms.forEach((z, at) => boxesAt[at].push(labelBox(c.x, c.y, c.name, z)));
      break;
    }
  }
  return placed;
}

/** A drawn pin row as the component knows it: its anchor in map units and how many pins it draws. */
export interface DrawnRow {
  anchorX: number;
  anchorY: number;
  pins: number;
}

/**
 * The cities a render shows, each at the level it is shown from (D10). A city whose label would
 * cover a drawn pin row at its own level's threshold moves to the next level where it does not;
 * past level 4 it is omitted from this render. Pin footprints stay fixed while distances grow, so a
 * label clear of a row at one zoom stays clear deeper in. Moving a city later never makes it collide
 * with another city: the generator already kept it clear of every city of the later levels.
 */
export function citiesClearOfPins(
  cities: readonly CityTuple[], rows: readonly DrawnRow[], zooms: readonly number[], pinPx: number, stepPx: number,
): CityTuple[] {
  const out: CityTuple[] = [];
  for (const city of cities) {
    const [name, x, y, level] = city;
    for (let l = level; l <= 4; l++) {
      const z = zooms[l - 1];
      const label = labelBox(x, y, name, z);
      if (rows.some((r) => boxesHit(label, pinRowBox(r.anchorX, r.anchorY, r.pins, z, pinPx, stepPx)))) continue;
      out.push(l === level ? city : [name, x, y, l as 1 | 2 | 3 | 4, city[4]]);
      break;
    }
  }
  return out;
}

/**
 * The rows a render draws, as `citiesClearOfPins` needs them: a pin whose member is not in the
 * render is not drawn (`PlacesMap` skips it), so it neither widens a row nor keeps a row alive.
 */
export function drawnRows(
  rows: readonly { anchorX: number; anchorY: number; pins: readonly { memberId: number }[] }[], memberIds: ReadonlySet<number>,
): DrawnRow[] {
  const out: DrawnRow[] = [];
  for (const r of rows) {
    const pins = r.pins.filter((p) => memberIds.has(p.memberId)).length;
    if (pins > 0) out.push({ anchorX: r.anchorX, anchorY: r.anchorY, pins });
  }
  return out;
}

/** The cities of a render split by level, level 1 first: one group per level in the city layer. */
export function citiesByLevel(cities: readonly CityTuple[]): CityTuple[][] {
  const out: CityTuple[][] = [[], [], [], []];
  for (const c of cities) out[c[3] - 1].push(c);
  return out;
}
