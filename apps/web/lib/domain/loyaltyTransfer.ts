// Point transfers (P8-42f) — the pure rules of a transfer: the clean pass that turns what Claude
// proposed about one mail into one cleaned side or nothing (SPEC.md D3), the compatibility rule that
// says whether a departure and a credit can be one transfer (D6), and the rule that says whether a
// mail side may take the place of a side a person typed (D7). No database, no SDK, no clock: the read
// pass (`lib/loyaltyTransferRead.ts`) and the store (`lib/loyaltyTransferStore.ts`) read rows, ask
// these functions, and perform what they decided.
//
// ─── THE MODEL ONLY PROPOSES ──────────────────────────────────────────────────────────────────
//
// `cleanTransfer` accepts only the closed answer shape: a plain object with exactly the seven keys
// of `TRANSFER_SCHEMA`, no more and no fewer. Anything else is "none", because an answer that is not
// the shape the request fixed is not an answer to that request. Inside the shape, the amount and the
// date decide whether the mail is usable at all; every other field is kept only when it has one of a
// closed set of forms, and is null otherwise.
//
// ─── AN AMOUNT IS DIGIT TEXT, NEVER A NUMBER ──────────────────────────────────────────────────
//
// A transfer's amount is the count of points or miles that left or arrived, as the mail printed it.
// The clean pass trims it and then requires the contract's own amount form (one to nine digits, no
// leading zero), reached through `LoyaltyTransferSideSchema.shape.amount` so the pattern lives in one
// place. A separator, a sign, a decimal point, an exponent, a unit word or a JSON number is never
// repaired: the whole mail is unusable. Direction is the side, never a sign, so nothing is negated.
//
// Nine digits times the ratio bound does not fit in a 32-bit integer, so every comparison of two
// amounts is a whole-number cross-multiplication in `BigInt` (SPEC.md A2). There is no division, no
// float and no `Number(...)` product anywhere in this file.
//
// ─── DATES ARE TEXT, DAY COUNTS ARE INTEGERS ───────────────────────────────────────────────────
//
// A date is `YYYY-MM-DD` text checked by 42c2's `isCalendarDate`; distances between two dates are
// 42e1's `nightsBetween`, integer day arithmetic on the parts. No JS Date is built, so no time zone
// can move a transfer across a window.
//
// ─── THE COUNTERPART'S TEXT NEVER LEAVES THIS FILE ────────────────────────────────────────────
//
// The other program a mail names is reduced here to the folded form `programCheck` compares (lower
// case, letters and digits only) and returned only as that form, for the store to resolve to a
// program id by exact match. The text itself is in no returned field, and nothing stores the form.

import {
  LOYALTY_TRANSFER_DATE_BACK_DAYS,
  LOYALTY_TRANSFER_PAIR_EARLY_DAYS,
  LOYALTY_TRANSFER_PAIR_WINDOW_DAYS,
  LOYALTY_TRANSFER_RATIO_MAX,
  LOYALTY_TRANSFER_TYPED_MATCH_DAYS,
  LoyaltyTransferSideSchema,
} from '@b8/contracts/loyalty';
import { isCalendarDate, keepSuffix, programNameForm } from './loyaltyRead';
import { nightsBetween } from './loyaltyBooking';

// ─── The clean pass (SPEC.md D3) ───────────────────────────────────────────────────────────────

/** The two directions a side can have: the departure (`out`) and the credit (`in`). */
export type TransferDirection = 'out' | 'in';

/**
 * One usable mail after the clean pass. `programName` is the CHECK-ONLY comparison form of the
 * program the mail says it is from; `counterpartForm` the folded form of the other program it names,
 * used only to resolve a program id. Neither is ever stored.
 */
export interface CleanSide {
  direction: TransferDirection;
  programName: string | null;
  suffix: string | null;
  counterpartForm: string | null;
  amount: string;
  date: string;
  reference: string | null;
}

/**
 * What the clean pass decided:
 *   none     — the model said neither, or the answer is not the closed shape. Nothing is stored.
 *   unusable — a departure or a credit whose amount or date makes the whole mail unusable.
 *   side     — one cleaned side.
 */
export type CleanTransfer =
  | { kind: 'none' }
  | { kind: 'unusable'; direction: TransferDirection }
  | { kind: 'side'; side: CleanSide };

/** The seven keys of the closed answer shape, exactly (the reader's `TRANSFER_SCHEMA`). */
const ANSWER_KEYS = ['amount', 'counterpartName', 'kind', 'memberNumberSuffix', 'programName', 'reference', 'transferDate'];

const COUNTERPART_MAX = 100;
const REFERENCE = /^[A-Z0-9-]{4,40}$/;

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** Exactly the seven keys, no more and no fewer. Order is irrelevant. */
function closedShape(raw: Record<string, unknown>): boolean {
  const keys = Object.keys(raw).sort();
  return keys.length === ANSWER_KEYS.length && keys.every((k, i) => k === ANSWER_KEYS[i]);
}

/**
 * The amount as stored, or null when the mail is unusable because of it. Only a string is read (a
 * JSON number is the model ignoring the schema, and converting it would be a repair); after trimming
 * it must be the contract's positive whole digit text.
 */
export function cleanTransferAmount(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const text = raw.trim();
  return LoyaltyTransferSideSchema.shape.amount.safeParse(text).success ? text : null;
}

/**
 * The side's date, or null when the mail is unusable because of it. A null date means the mail's
 * received date; a stated one must be a real calendar date no more than
 * `LOYALTY_TRANSFER_DATE_BACK_DAYS` before the received date and no more than one day after it
 * (a credit can be dated in the program's time zone, a day ahead of the inbox's).
 */
function cleanTransferDate(raw: unknown, receivedOn: string): string | null {
  if (raw === null) return receivedOn;
  if (!isCalendarDate(raw)) return null;
  const after = nightsBetween(receivedOn, raw);
  return after <= 1 && after >= -LOYALTY_TRANSFER_DATE_BACK_DAYS ? raw : null;
}

/** A printed reference: trimmed and upper-cased, then four to forty letters, digits or hyphens. */
function cleanReference(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const ref = raw.trim().toUpperCase();
  return REFERENCE.test(ref) ? ref : null;
}

/**
 * The folded form of the counterpart the mail names: trimmed, one to a hundred characters, then the
 * normalisation `programCheck` applies to a program's name (lower case, letters and digits only).
 * Null when nothing usable is left. The text itself is dropped here.
 */
export function counterpartForm(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const text = raw.trim();
  if (text.length < 1 || text.length > COUNTERPART_MAX) return null;
  const form = foldProgramName(text);
  return form === '' ? null : form;
}

/** The comparison form of a program's stored name or alias, exactly as `programCheck` folds it. */
export const foldProgramName = (name: string): string => name.toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * THE CLEAN PASS. `receivedOn` is the mail's received date, the default and the anchor of the date
 * window. Pure: it reads nothing but its two arguments.
 */
export function cleanTransfer(raw: unknown, receivedOn: string): CleanTransfer {
  if (!isPlainObject(raw) || !closedShape(raw)) return { kind: 'none' };
  if (raw.kind !== 'transfer_out' && raw.kind !== 'transfer_in') return { kind: 'none' };
  const direction: TransferDirection = raw.kind === 'transfer_out' ? 'out' : 'in';
  const amount = cleanTransferAmount(raw.amount);
  const date = cleanTransferDate(raw.transferDate, receivedOn);
  if (amount === null || date === null) return { kind: 'unusable', direction };
  return {
    kind: 'side',
    side: {
      direction,
      programName: programNameForm(raw.programName),
      suffix: keepSuffix(raw.memberNumberSuffix),
      counterpartForm: counterpartForm(raw.counterpartName),
      amount,
      date,
      reference: cleanReference(raw.reference),
    },
  };
}

// ─── Compatibility (SPEC.md D6) ────────────────────────────────────────────────────────────────

/**
 * A side as the pairing sees it. `memberId` is the household member who holds `membershipId`; both
 * are null for an unplaced side. `counterpartId` is the resolved other program, or null.
 */
export interface PairSide {
  programId: number;
  counterpartId: number | null;
  membershipId: number | null;
  memberId: number | null;
  amount: string;
  date: string;
  reference: string | null;
}

/** Whether two amounts are within the ratio bound either way, by whole-number cross-multiplication. */
export function ratioWithinBound(amountOut: string, amountIn: string): boolean {
  const out = BigInt(amountOut);
  const inn = BigInt(amountIn);
  const bound = BigInt(LOYALTY_TRANSFER_RATIO_MAX);
  return inn * bound >= out && inn <= out * bound;
}

/**
 * Whether a credit dated `inDate` can belong to a departure dated `outDate`: on or after the
 * departure minus `LOYALTY_TRANSFER_PAIR_EARLY_DAYS`, on or before it plus
 * `LOYALTY_TRANSFER_PAIR_WINDOW_DAYS`, both ends inclusive.
 */
export function pairWindowHolds(outDate: string, inDate: string): boolean {
  const days = nightsBetween(outDate, inDate);
  return days >= -LOYALTY_TRANSFER_PAIR_EARLY_DAYS && days <= LOYALTY_TRANSFER_PAIR_WINDOW_DAYS;
}

/**
 * THE COMPATIBILITY RULE. An out side and an in side can be one transfer exactly when all five hold:
 *   1. two programs; each counterpart is unknown or the other side's program; at least one is known
 *      (two sides that each name nothing are two unrelated events as far as anything can tell);
 *   2. both placed, on memberships of one household member (an unplaced side pairs with nothing);
 *   3. the credit's date is in the pairing window of the departure's;
 *   4. the amounts are within the ratio bound either way (bigint cross-multiplication);
 *   5. two printed references are equal (a missing one does not matter).
 * The mutual-unique rule is not here: it is about the other open sides, and belongs to the pairing.
 */
export function transferSidesCompatible(out: PairSide, inn: PairSide): boolean {
  if (out.programId === inn.programId) return false;
  if (out.counterpartId !== null && out.counterpartId !== inn.programId) return false;
  if (inn.counterpartId !== null && inn.counterpartId !== out.programId) return false;
  if (out.counterpartId === null && inn.counterpartId === null) return false;
  if (out.membershipId === null || inn.membershipId === null || out.memberId === null || out.memberId !== inn.memberId) return false;
  if (!pairWindowHolds(out.date, inn.date)) return false;
  if (!ratioWithinBound(out.amount, inn.amount)) return false;
  if (out.reference !== null && inn.reference !== null && out.reference.toUpperCase() !== inn.reference.toUpperCase()) return false;
  return true;
}

// ─── Supersession of a typed side (SPEC.md D7) ─────────────────────────────────────────────────

/** A stored side that a mail side might take the place of. */
export interface StoredSide {
  direction: TransferDirection;
  programId: number;
  membershipId: number | null;
  counterpartId: number | null;
  date: string;
  source: 'email' | 'typed';
  /** Whether the side's transfer is dismissed. */
  dismissed: boolean;
}

/** A mail side being recorded. It is always placed: an unplaced side supersedes nothing. */
export interface IncomingSide {
  direction: TransferDirection;
  programId: number;
  membershipId: number;
  counterpartId: number | null;
  date: string;
}

/**
 * Whether the mail side `mail` qualifies to supersede the stored side `stored`: a TYPED side of a
 * non-dismissed transfer, of the same direction, program and membership, whose counterpart does not
 * contradict the mail's (either unknown, or equal), dated within `LOYALTY_TRANSFER_TYPED_MATCH_DAYS`
 * either way. A mail side is never superseded. Uniqueness (exactly one qualifying typed side) is the
 * store's test over all of them; this answers for one.
 */
export function typedSideSuperseded(stored: StoredSide, mail: IncomingSide): boolean {
  if (stored.source !== 'typed' || stored.dismissed) return false;
  if (stored.direction !== mail.direction || stored.programId !== mail.programId || stored.membershipId !== mail.membershipId) return false;
  if (stored.counterpartId !== null && mail.counterpartId !== null && stored.counterpartId !== mail.counterpartId) return false;
  return Math.abs(nightsBetween(stored.date, mail.date)) <= LOYALTY_TRANSFER_TYPED_MATCH_DAYS;
}
