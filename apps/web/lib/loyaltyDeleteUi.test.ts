// P8-42i14 — deleting a membership from its /travel row: the trash icon and its confirm dialog by static
// render (T42i14-U1), and the dialog's client handler with a fake sender and a stubbed fetch (T42i14-U2).
// No browser and no jsdom here (the repo has no DOM renderer); what the dialog does in a real browser
// (Escape, the backdrop, focus, the 409 shown in place) is the browser run in EVIDENCE.md, and what the
// route does against Postgres is `app/api/v1/loyalty/loyaltyDelete.test.ts`.
//
// EVERYTHING IS FABRICATED: ZQ42I names, small whole numbers, ids made up here.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LoyaltyOverview } from '@b8/contracts/loyalty';
import TravelBalancesTable from '@/components/TravelBalancesTable';
import LoyaltyDeleteMembership, {
  certificatesLine,
  deleteDialogAction,
  deleteMembershipPath,
  readingsLine,
} from '@/components/LoyaltyDeleteMembership';
import { sendDelete } from '@/components/LoyaltyRequest';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {} }) }));

const SOURCE = readFileSync(fileURLToPath(new URL('../components/LoyaltyDeleteMembership.tsx', import.meta.url)), 'utf8');
const textOf = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const occurrences = (text: string, s: string) => text.split(s).length - 1;

// ─── A small fabricated household: one hotel program, three memberships ────────────────────────

const membership = (id: number, name: string, over: Record<string, unknown> = {}) => ({
  id, memberId: id + 100, memberDisplayName: name, programId: 1, memberNumberMasked: null, tier: null, balance: null, unit: null,
  asOf: null, source: null, cardAccountId: null, cardAccountName: null, benefit: null, feeWatch: null, earn: null, earnEstimate: null, earnComparison: null,
  ...over,
});
const instrument = (id: number, membershipId: number, usedOn: string | null) => ({
  id, membershipId, kind: 'free_night', description: `ZQ42I night ${id}`, issuedOn: null, expiresOn: null, usedOn, source: 'typed',
});
const OVERVIEW = {
  members: [],
  programs: [{ id: 1, name: 'ZQ42I Harbour Hotels', kind: 'hotel', defaultUnit: 'points', aliases: [] }],
  cards: [{ programId: 1, programName: 'ZQ42I Harbour Hotels', programKind: 'hotel', memberships: [
    // Ana: a reading, two unused certificates and one used one (all three go with a delete).
    membership(11, 'ZQ42I Ana', { balance: '5', unit: 'points', asOf: '2026-06-01', source: 'typed' }),
    // Ben: no reading at all, one certificate (used).
    membership(12, 'ZQ42I Ben'),
    // Cleo: a reading of zero, no certificate.
    membership(13, 'ZQ42I Cleo', { balance: '0', unit: 'points', asOf: '2026-06-02', source: 'typed' }),
  ] }],
  instruments: [instrument(1, 11, null), instrument(2, 11, null), instrument(3, 11, '2026-01-01'), instrument(4, 12, '2026-01-01')],
  cardAccounts: [],
  inbox: { configured: false, lastCheck: null, unknownSenders: [], senderDomains: [], forwardingAddresses: [], coverage: [] },
  inboxRead: { readable: false, counts: { pending: 0 }, queue: [], coverage: [], fromMail: [], screenshotDue: [] },
} as unknown as LoyaltyOverview;

const board = () => renderToStaticMarkup(createElement(TravelBalancesTable, { overview: OVERVIEW, today: '2026-06-10' }));
const rowsOf = (html: string) => new Map(html.split('<div data-membership-id="').slice(1).map((chunk) => [Number(chunk.slice(0, chunk.indexOf('"'))), chunk]));

describe('deleting a membership on /travel (P8-42i14)', () => {
  afterEach(() => { vi.unstubAllGlobals(); });

  it('T42i14-U1: one trash icon per row after the camera; its dialog closed, titled, counted, Cancel focused first and a red Delete', () => {
    const html = board();
    const rows = rowsOf(html);
    expect([...rows.keys()]).toEqual([11, 12, 13]);
    const want: Record<number, { holder: string; readings: string; certificates: string }> = {
      11: { holder: 'ZQ42I Harbour Hotels · ZQ42I Ana', readings: 'All its balance readings', certificates: '3 certificates' },
      12: { holder: 'ZQ42I Harbour Hotels · ZQ42I Ben', readings: 'No balance readings', certificates: '1 certificate' },
      13: { holder: 'ZQ42I Harbour Hotels · ZQ42I Cleo', readings: 'All its balance readings', certificates: 'No certificates' },
    };
    for (const [id, row] of rows) {
      const w = want[id];
      // The trigger: one per row, named for the membership, muted gray, red on hover, a 32 px target.
      const triggers = [...row.matchAll(/<button type="button" aria-label="([^"]*)" aria-haspopup="dialog" title="[^"]*" data-delete-membership="(\d+)" class="([^"]*)"/g)];
      expect(triggers, String(id)).toHaveLength(1);
      expect(triggers[0][1]).toBe(`Delete ${w.holder}`);
      expect(Number(triggers[0][2])).toBe(id);
      expect(triggers[0][3].split(' ')).toEqual(expect.arrayContaining(['size-8', 'text-gray-400', 'hover:text-red-600']));
      expect(triggers[0][3]).not.toMatch(/(^|\s)(text-red|bg-red)/);
      // The last action, after the camera, in the last column from `sm` up.
      const camera = row.indexOf('Update from screenshot');
      const cell = row.indexOf('data-cell="delete"');
      expect(camera, String(id)).toBeGreaterThan(0);
      expect(cell, String(id)).toBeGreaterThan(camera);
      expect(row).toMatch(/<div data-cell="delete" class="[^"]*\bsm:col-start-11\b/); // P8-42i15: the history icon took a column ahead
      // The dialog: one, rendered closed, labelled by its title.
      const dialogs = [...row.matchAll(/<dialog([^>]*)>([\s\S]*?)<\/dialog>/g)].filter((d) => d[1].includes('data-delete-dialog'));
      expect(dialogs, String(id)).toHaveLength(1);
      const [, attrs, body] = dialogs[0];
      expect(attrs).not.toMatch(/\bopen\b/);
      expect(attrs).toContain(`aria-labelledby="delete-membership-${id}"`);
      expect(body).toContain(`<h2 id="delete-membership-${id}"`);
      expect(textOf(body)).toContain(`Delete ${w.holder}?`);
      expect(body).toContain(`<li data-delete-count="readings">${w.readings}</li>`);
      expect(body).toContain(`<li data-delete-count="certificates">${w.certificates}</li>`);
      expect(occurrences(body, 'This cannot be undone.')).toBe(1);
      expect(body).toContain('aria-label="Close"');
      expect(body).not.toContain('role="alert"');
      // Cancel first, with the default focus; Delete red and without it.
      const buttons = [...body.matchAll(/<button type="button"([^>]*)>([^<]*)<\/button>/g)].map((b) => ({ attrs: b[1], text: b[2] }));
      expect(buttons.map((b) => b.text)).toEqual(['Cancel', 'Delete']);
      expect(buttons[0].attrs).toContain('autofocus=""');
      expect(buttons[1].attrs).not.toContain('autofocus');
      expect(buttons[1].attrs).toMatch(/class="[^"]*\bbg-red-600\b[^"]*\btext-white\b/);
      expect(buttons[0].attrs).not.toContain('red');
      expect(buttons.every((b) => !/\bdisabled=""/.test(b.attrs))).toBe(true);
    }
    // A row with no reading never shows a zero, the dialog included.
    expect(textOf(rows.get(12)!)).not.toMatch(/(^|\s)0(\s|$)/);
    expect(occurrences(html, 'data-delete-dialog')).toBe(3);

    // The pure wordings, and the component on its own.
    expect(readingsLine(false)).toBe('No balance readings');
    expect(readingsLine(true)).toBe('All its balance readings');
    expect([0, 1, 2, 12].map(certificatesLine)).toEqual(['No certificates', '1 certificate', '2 certificates', '12 certificates']);
    const alone = renderToStaticMarkup(createElement(LoyaltyDeleteMembership, { membershipId: 7, holder: 'ZQ42I Wings · ZQ42I Dan', hasReading: false, certificates: 0 }));
    expect(textOf(alone)).toBe('Delete ZQ42I Wings · ZQ42I Dan? This removes the membership with: No balance readings No certificates Its earn rates and elite target The person and the program stay. This cannot be undone. Cancel Delete');

    // The wiring the handler test cannot see: Cancel and Delete press their own action, both are
    // disabled while sending, Escape and the backdrop do nothing while busy, and the opener moves the
    // focus to Cancel.
    expect(SOURCE).toMatch(/<button ref=\{cancel\} type="button" autoFocus disabled=\{sending\} onClick=\{\(\) => press\('cancel'\)\}/);
    expect(SOURCE).toMatch(/<button type="button" disabled=\{sending\} onClick=\{\(\) => press\('delete'\)\}/);
    expect(occurrences(SOURCE, "press('delete')")).toBe(1);
    expect(SOURCE).toContain('onCancel={(e) => { if (busy.current) e.preventDefault(); }}');
    expect(SOURCE).toContain('if (e.target === dialog.current && !busy.current) dialog.current?.close();');
    expect(SOURCE).toContain('dialog.current?.showModal(); cancel.current?.focus();');
    expect(SOURCE).toContain('send: sendDelete');
  });

  it('T42i14-U2: Cancel sends nothing; Delete sends DELETE to the exact path; a refusal keeps the dialog open with the message; a 404 closes and refreshes', async () => {
    const calls: string[] = [];
    const deps = (answer: { ok: true } | { ok: false; status: number | null; message: string }) => {
      const close = vi.fn();
      const refresh = vi.fn();
      return { close, refresh, membershipId: 42, send: async (path: string) => { calls.push(path); return answer; } };
    };
    expect(deleteMembershipPath(42)).toBe('/api/v1/loyalty/memberships/42');

    // Cancel: closes, sends nothing, refreshes nothing.
    const c = deps({ ok: true });
    expect(await deleteDialogAction('cancel', c)).toEqual({ sent: false, error: null });
    expect(calls).toEqual([]);
    expect(c.close).toHaveBeenCalledTimes(1);
    expect(c.refresh).not.toHaveBeenCalled();

    // Delete, accepted: one request to the exact path, then close and refresh.
    const d = deps({ ok: true });
    expect(await deleteDialogAction('delete', d)).toEqual({ sent: true, error: null });
    expect(calls).toEqual(['/api/v1/loyalty/memberships/42']);
    expect(d.close).toHaveBeenCalledTimes(1);
    expect(d.refresh).toHaveBeenCalledTimes(1);

    // Delete, refused (the 409): the message, the dialog stays open, nothing refreshes.
    const message = 'A hotel stay is recorded on this membership. Nothing was deleted.';
    const r = deps({ ok: false, status: 409, message });
    expect(await deleteDialogAction('delete', r)).toEqual({ sent: true, error: message });
    expect(r.close).not.toHaveBeenCalled();
    expect(r.refresh).not.toHaveBeenCalled();

    // A1 (review N2): a 404 means already gone (a lost 204, then a retry): closed and refreshed like a
    // success, and "No such record." is never shown. Any other refusal still shows its message.
    const gone = deps({ ok: false, status: 404, message: 'No such record.' });
    expect(await deleteDialogAction('delete', gone)).toEqual({ sent: true, error: null });
    expect(gone.close).toHaveBeenCalledTimes(1);
    expect(gone.refresh).toHaveBeenCalledTimes(1);
    const offline = deps({ ok: false, status: null, message: 'The server could not be reached. Try again.' });
    expect(await deleteDialogAction('delete', offline)).toEqual({ sent: true, error: 'The server could not be reached. Try again.' });
    expect(offline.close).not.toHaveBeenCalled();

    // `sendDelete` against a stubbed fetch: the method is DELETE with no body; 204 is success; a 409
    // envelope gives the server's message; a 404 too; an unreachable server a fixed sentence.
    const seen: { url: string; init: RequestInit | undefined }[] = [];
    const answerWith = (res: Response | Error) => vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      seen.push({ url, init });
      if (res instanceof Error) throw res;
      return res;
    }));
    answerWith(new Response(null, { status: 204 }));
    expect(await sendDelete('/api/v1/loyalty/memberships/42')).toEqual({ ok: true });
    expect(seen).toEqual([{ url: '/api/v1/loyalty/memberships/42', init: { method: 'DELETE' } }]);
    answerWith(Response.json({ success: false, error: { code: 'MEMBERSHIP_IN_USE', message } }, { status: 409 }));
    expect(await sendDelete('/api/v1/loyalty/memberships/42')).toEqual({ ok: false, status: 409, message });
    answerWith(Response.json({ success: false, error: { code: 'NOT_FOUND', message: 'No such record.' } }, { status: 404 }));
    expect(await sendDelete('/api/v1/loyalty/memberships/42')).toEqual({ ok: false, status: 404, message: 'No such record.' });
    answerWith(new Error('offline'));
    expect(await sendDelete('/api/v1/loyalty/memberships/42')).toEqual({ ok: false, status: null, message: 'The server could not be reached. Try again.' });
  });
});
