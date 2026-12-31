import type { NextRequest } from 'next/server';
import { loadRetirement, saveRetirement, type RetirementSaveRefusal } from '@/lib/retirementStore';
import { RetirementSettingsRequestSchema } from '@b8/contracts/retirement';
import { callerOf, invalid, ok } from '../places/placesResponses';

// Retirement projection (RT1) — the household's projection inputs: birth year and month, the two ages, the growth rate
// and the linked investment accounts (any non-liability investment account, whatever its subtype: RT3 D1, supersedes RT1
// A0-1), answered with the accounts the picker may offer and each linked account's latest reading. RT2 adds the optional
// yearly spend (integer cents, today's dollars; null is "no drawdown") and the inflation rate in basis points; a PUT that omits them stores null and the default (the store's rule). The projection itself is not in the answer: it is a pure function of these and of the database's date, run
// by the page (`lib/domain/retirementProjection.ts`).
//
// THE PLACES RESPONSES, REUSED, as `fares/settings` does: the caller check, the envelope and the refusal body. The caller
// is resolved first, so a read-scope token may GET and is refused (403) on the PUT before the body is read, and a refused
// write changes nothing.
//
// A REFUSED BODY ECHOES NOTHING. The schema's own messages can name an unexpected key, and an account refusal could name
// the account, both of which are input; so every refusal answers one of the fixed sentences below instead.

const INVALID_BODY =
  'The retirement settings are not valid. Give a birth year and month, two ages from 18 to 100 with retirement not after the first withdrawal, a growth rate from 0 to 25 percent, an optional yearly spend of whole cents up to the limit, and an inflation rate from 0 to 25 percent.';

const REFUSAL: Record<RetirementSaveRefusal, string> = {
  BIRTH_AFTER_TODAY: 'The birth month cannot be after this month.',
  ACCOUNT_NOT_ELIGIBLE: 'Only an investment account that is not a liability can be linked.',
};

/** `GET /api/v1/retirement` — the settings (null when none are saved), the eligible accounts and the linked readings. */
export async function GET(req: NextRequest) {
  const caller = await callerOf(req);
  if (caller instanceof Response) return caller;
  return ok(await loadRetirement());
}

/** `PUT /api/v1/retirement` — replaces the settings and the linked accounts in one transaction; the answer is the GET's. */
export async function PUT(req: NextRequest) {
  const caller = await callerOf(req);
  if (caller instanceof Response) return caller;
  const parsed = RetirementSettingsRequestSchema.safeParse(await req.json().catch(() => undefined));
  if (!parsed.success) return invalid(INVALID_BODY);
  const saved = await saveRetirement(parsed.data);
  return saved.ok ? ok(saved.value) : invalid(REFUSAL[saved.refusal]);
}
