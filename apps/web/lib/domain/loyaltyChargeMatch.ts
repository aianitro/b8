// Stay charges (P8-42e2c) — THE TEXT SIGNAL, stated once (SPEC.md D3a).
//
// Whether a ledger charge's text plausibly names a hotel stay is decided here and nowhere else. The
// daily pass (`lib/loyaltyChargeMatch.ts`) and the loader and route (`lib/loyaltyChargeStore.ts`) both
// call `chargeTextSignal`, so a stop word or a partial word cannot match in one and not in the other —
// the "two copies of the rule" failure this repo has already paid for once with two independent
// "latest valuation" reducers.
//
// ─── THE RULE ────────────────────────────────────────────────────────────────────────────────
//
// Every string is folded: lower case, every run of characters that are neither a letter nor a digit
// turned into one space, trimmed. A QUALIFYING WORD is a whole word of at least three characters that
// is not a stop word. The signal holds when either
//
//   (A) the stay states a property with at least one qualifying word, and the charge's text (its name
//       and its merchant, folded and joined by a space) contains, as whole words, at least
//       min(2, number of the property's distinct qualifying words) of them; or
//   (B) the charge's text contains, as a whole word, the FIRST qualifying word of the program's name.
//
// Two words for a property, not one, because hotel names share their generic halves: one shared word
// ("grand", a city) is how an unrelated restaurant in the same town would read as the hotel. A
// property with a single qualifying word can only ever require that one.
//
// WHOLE WORDS ONLY. Words are compared as members of a set, never by substring, so a property word
// inside a longer word ("grand" in "grandview") is not a match.
//
// THE STOP WORDS are the words that appear in many hotel and program names and so identify none of
// them: articles and joiners, and the generic hotel vocabulary. They are fixed (SPEC.md Non-goals: the
// person does not edit them).
//
// PURE. Four strings in, a boolean out. No database, no clock, no state, and the input is not touched.

/** Words that never qualify, however long. */
const STOP_WORDS: ReadonlySet<string> = new Set([
  'the', 'and', 'of', 'at', 'by', 'inn', 'spa', 'one', 'world', 'club',
  'hotel', 'hotels', 'resort', 'resorts', 'suite', 'suites', 'rewards',
]);

/** The shortest word that can qualify. */
const MIN_WORD = 3;

/** What the signal is decided from. Each text may be absent; nothing else is read. */
export interface ChargeTextInput {
  /** The stay's property as stored, or null when the mail or the person did not state one. */
  readonly property: string | null;
  /** The program's name. */
  readonly programName: string;
  /** The ledger row's own text (its `name` column), or null. */
  readonly chargeText: string | null;
  /** The ledger row's merchant (its `merchant_name` column), or null. */
  readonly chargeMerchant: string | null;
}

/** Lower case, every run of non-letter, non-digit characters one space, trimmed. */
function fold(text: string | null): string {
  return (text ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

/** The words of a folded text, in order; none for an empty text. */
const wordsOf = (folded: string): string[] => (folded === '' ? [] : folded.split(' '));

const qualifies = (word: string): boolean => word.length >= MIN_WORD && !STOP_WORDS.has(word);

/** True when the charge's text plausibly names this stay's property or program (SPEC.md D3a). */
export function chargeTextSignal(input: ChargeTextInput): boolean {
  const charge = new Set(wordsOf(`${fold(input.chargeText)} ${fold(input.chargeMerchant)}`.trim()));
  if (charge.size === 0) return false;

  // (A) the property: enough of its distinct qualifying words, each present as a whole word.
  const propertyWords = [...new Set(wordsOf(fold(input.property)).filter(qualifies))];
  if (propertyWords.length > 0) {
    const needed = Math.min(2, propertyWords.length);
    if (propertyWords.filter((w) => charge.has(w)).length >= needed) return true;
  }

  // (B) the program: its first qualifying word, present as a whole word.
  const programWord = wordsOf(fold(input.programName)).find(qualifies);
  return programWord !== undefined && charge.has(programWord);
}
