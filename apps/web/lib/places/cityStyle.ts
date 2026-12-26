// Places (PL3) — how a city label looks, defined once (SPEC-PL3 D12).
//
// The app has no dark theme, and a label can sit on white land, grey land, any step of the slate
// ramp, or a member's palette colour in focus view. So legibility is made structural instead of
// depending on what is underneath: the text is near-black with a white halo drawn behind it
// (`paint-order: stroke`), and the dot is dark grey with a white ring. Against its own halo or ring
// each is above 7:1 (mapCitiesUi.test.ts PL3-W5 checks it with its own contrast arithmetic), whatever
// the fill below.
//
// Every size is in screen pixels. The city layer is counter-zoomed as a whole (`counterZoomSize`,
// `counterZoomScale`), so inside it a pixel is a screen pixel at every zoom and labels and dots stay
// the same size, as pins do.

/** Label text, Tailwind gray-800. */
export const CITY_TEXT = '#1f2937';
/** The dot, Tailwind gray-700. */
export const CITY_DOT = '#374151';
/** The halo behind the text. */
export const CITY_HALO = '#ffffff';
/** The ring round the dot. */
export const CITY_RING = '#ffffff';

/** The label's font size, px. */
export const CITY_FONT_PX = 11;
/** The dot's diameter, px. */
export const CITY_DOT_PX = 4;
/** The halo's stroke width, px (half of it shows outside the glyph). */
export const CITY_HALO_PX = 3;
/** The ring's stroke width, px. */
export const CITY_RING_PX = 1;
/** The text starts this far right of the dot's centre, px (the box model's 4 px, cityLayer.ts). */
export const CITY_LABEL_GAP_PX = 4;
/**
 * How far below the dot's centre the text's baseline sits, px, so the text is centred on the dot
 * without relying on `dominant-baseline`, whose inheritance differs between browsers.
 */
export const CITY_BASELINE_PX = 3.9;

/** The city layer's width and height: `--map-z` times the zoom layer's, before its scale below. */
export const counterZoomSize = 'calc(100% * var(--map-z, 1))';
/** The city layer's scale, about its top-left corner: the inverse of the zoom layer's `--map-z`. */
export const counterZoomScale = 'scale(calc(1 / var(--map-z, 1)))';
