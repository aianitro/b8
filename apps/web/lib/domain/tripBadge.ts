// Trip badge (TR1g) — the pure half: the one character a /transactions row shows for the trip it is
// linked to, and the shape the page sends for that link.
//
// ONE GRAPHEME, NOT ONE CODE UNIT. A trip name is typed by a person, and people name trips with an
// emoji, an accented letter or a number as often as with a plain ASCII letter. `name[0]` on `🌴 Bali`
// is half a surrogate pair, which renders as a replacement box; on `é` typed as `e` plus a combining
// accent it drops the accent; on a family emoji it shows one member of the family. An extended
// grapheme cluster (`Intl.Segmenter` with `granularity: 'grapheme'`) is what a reader calls "the first
// character", so that is what is taken.
//
// UPPERCASED ONCE, AND STILL ONE GRAPHEME AFTERWARDS. `toUpperCase()` can lengthen a string: `ß`
// becomes `SS`. A badge is a fixed box sized for one character, so the uppercased result is segmented
// again and only its first grapheme is kept (`S`). A character with no case (a digit, a quote, an
// emoji) comes back from `toUpperCase()` unchanged and is shown as itself.

/**
 * The trip a /transactions row is linked to, as the page sends it: `trips.id` and `trips.name` as
 * stored. `null` on a row with no link AND on a row gift-masked for the viewer — the two are the same
 * value on purpose, so the key itself discloses nothing. Never `{ id, name: null }`.
 */
export type TripBadgeRef = { id: number; name: string };

/** Built once: a segmenter holds no per-call state, and the table calls this once per linked row. */
const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

function firstGrapheme(text: string): string | null {
  for (const { segment } of graphemes.segment(text)) return segment;
  return null;
}

/**
 * The badge's character for a trip named `name`: the first grapheme after trimming, uppercased, and
 * always exactly one grapheme. `?` for a name that is empty after trimming. `trips.name` cannot be
 * empty (its CHECK requires one to eighty characters, already trimmed), so `?` is defensive: a badge
 * with nothing in it would be a blank box that still links somewhere.
 */
export function tripInitial(name: string): string {
  const first = firstGrapheme(name.trim());
  if (first === null) return '?';
  return firstGrapheme(first.toUpperCase()) ?? '?';
}
