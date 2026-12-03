// Expiry alerts (P8-42g) — the browser half of the inactivity rule form in the `Expiry watch` section:
// the one place its request is built and sent. The section sends nothing itself (SPEC.md D8); it calls
// this function from its event handlers, and after a success the page re-reads its server props.
//
// ONE ROUTE AND NOTHING ELSE. The program id is the only value written into the path, and the body is
// exactly the contract's request shape, so the server's strict parse sees what the person typed.
//
// A REFUSAL IS A FIXED RESULT. The server's own refusal sentence is shown, which never echoes what was
// sent; a network failure or an unreadable answer is one fixed sentence of this file. Never throws.

import type { LoyaltyInactivityRuleRequest } from '@b8/contracts/loyalty';

/** The rule route of one program: the id, and nothing else, is written into the path. */
export const inactivityPath = (programId: number) => `/api/v1/loyalty/programs/${programId}/inactivity`;

export type RuleWriteResult = { ok: true } | { ok: false; message: string };

const UNREADABLE = 'That did not work. Try again.';
const UNREACHABLE = 'The server could not be reached. Try again.';

/** Sets (a whole number of months) or clears (null) the inactivity rule of program `programId`. */
export async function saveInactivityRule(programId: number, body: LoyaltyInactivityRuleRequest): Promise<RuleWriteResult> {
  try {
    const res = await fetch(inactivityPath(programId), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => null);
    if (data?.success === true) return { ok: true };
    const message = data?.error?.message;
    return { ok: false, message: typeof message === 'string' ? message : UNREADABLE };
  } catch {
    return { ok: false, message: UNREACHABLE };
  }
}
