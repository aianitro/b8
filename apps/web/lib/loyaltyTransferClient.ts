// Point transfers (P8-42f) — the browser half of the `Point transfers` section: the one place its
// requests are built and sent. The section component sends nothing itself (SPEC.md D10); it calls
// these two functions from its event handlers, and after a success the page re-reads its server props.
//
// TWO ROUTES AND NOTHING ELSE. The create route takes the typed transfer, and the action route takes
// one action on one transfer, whose id is the only value ever written into a path. The bodies are
// exactly the contract's request shapes, so the server's strict parse sees what the person chose.
//
// A REFUSAL IS A FIXED RESULT. The server's own refusal sentence is shown, which never echoes what was
// sent; a network failure or an unreadable answer is one fixed sentence of this file. Never throws.

import type { LoyaltyTransferActionRequest, LoyaltyTransferCreateRequest } from '@b8/contracts/loyalty';

/** The create route. */
export const TRANSFERS_PATH = '/api/v1/loyalty/transfers';
/** The action route of one transfer: the id, and nothing else, is written into the path. */
export const transferPath = (id: number) => `${TRANSFERS_PATH}/${id}`;

export type TransferWriteResult = { ok: true } | { ok: false; message: string };

const UNREADABLE = 'That did not work. Try again.';
const UNREACHABLE = 'The server could not be reached. Try again.';

async function postJson(path: string, body: unknown): Promise<TransferWriteResult> {
  try {
    const res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => null);
    if (data?.success === true) return { ok: true };
    const message = data?.error?.message;
    return { ok: false, message: typeof message === 'string' ? message : UNREADABLE };
  } catch {
    return { ok: false, message: UNREACHABLE };
  }
}

/** Sends a typed transfer. */
export const createTransfer = (body: LoyaltyTransferCreateRequest): Promise<TransferWriteResult> => postJson(TRANSFERS_PATH, body);

/** Sends one action on transfer `id`. */
export const actOnTransfer = (id: number, body: LoyaltyTransferActionRequest): Promise<TransferWriteResult> => postJson(transferPath(id), body);
