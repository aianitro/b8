#!/usr/bin/env node
// TR1ae — the first-time-place marks in a real browser (SPEC.md acceptance #14, "Probe checks" PR-1 to PR-9), at 1440 px
// and at 390 px with touch and the installed-app display mode.
//
//   rm -rf apps/web/.next/dev && node plan/tasks/TR1ae-new-place-detection/probe.mjs     (from the repo root)
//
// Adapted from `plan/tasks/TR1ac-one-place-search/probe.mjs`: a throwaway database made and dropped by name
// (`b8_tr1ae_screens`, never read from the environment), the demo seed, a minted session, and headless Chrome over its
// DevTools protocol (web port 3199, CDP port 9339). Before any page script runs, a `fetch` wrapper records
// `{ method, path, body }` of every request to `/api/v1/trips`, so each step asserts what it sent (or that it sent nothing).
//
// FABRICATED DATA ONLY. The demo seed's trips are deleted; the members `ZQNP Ann`, `ZQNP Bob`, `ZQNP Cy` and the items of the
// SPEC's seed table are made afresh for each viewport (PR-4 and PR-5 edit D):
//   ZQNP A  Past (went), 2084 (year)       Ann            NZ
//   ZQNP B  Past (went), 2086-05 (month)   Ann, Bob       NZ, WY
//   ZQNP C  Past, undated                  Cy             IS
//   ZQNP D  Upcoming, 2087-03-10 (day)     Ann, Bob, Cy   NZ, IS, PF, the town Zqtown in VT
//   ZQNP E  Upcoming, 2088-01-15 (day)     Bob            PF
// Every date is a literal far from today; the probe does no date arithmetic and reads no clock. The first failed assertion
// throws; the process exits non-zero after cleaning up. Every observation is one `PROBE` line for EVIDENCE.md. PNGs go to
// `TR1AE_SHOTS` or a new temporary directory, never the repo.

import { spawn, execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const WEB = join(ROOT, 'apps/web');
const OUT = process.env.TR1AE_SHOTS ?? mkdtempSync(join(tmpdir(), 'tr1ae-shots-'));
const DB = 'b8_tr1ae_screens';
const PORT = 3199;
const CDP_PORT = 9339;
const BASE = `http://127.0.0.1:${PORT}`;
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const env = { ...process.env, DATABASE_URL: `postgresql://localhost/${DB}`, NEXT_TELEMETRY_DISABLED: '1' };
/** Cy's name for the long-name check of PR-8: `ZQNP ` and thirty letters. */
const LONG_CY = `ZQNP ${'Cyzqlongname'.repeat(3).slice(0, 30)}`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { stdio: ['ignore', 'ignore', 'inherit'], ...opts });
const psql = (sql) => execFileSync('psql', ['-d', DB, '-v', 'ON_ERROR_STOP=1', '-Atqc', sql], { encoding: 'utf8' }).trim();

let checks = 0;

function prepareDatabase() {
  run('dropdb', ['--if-exists', DB]);
  run('createdb', [DB]);
  run('npx', ['node-pg-migrate', 'up', '-m', 'migrations'], { cwd: ROOT, env });
  run('node', ['scripts/seed-demo.mjs', '--yes-wipe-my-database'], { cwd: WEB, env });
  const token = randomBytes(32).toString('hex');
  const hash = createHash('sha256').update(token).digest('hex');
  psql(`
    INSERT INTO users (display_name, is_owner) VALUES ('Owner', TRUE);
    INSERT INTO webauthn_credentials (credential_id, public_key, sign_count, enrolled_via, user_id)
      VALUES ('tr1ae-cred', '\\x00'::bytea, 0, 'bootstrap', (SELECT id FROM users WHERE is_owner));
    INSERT INTO auth_sessions (token_hash, credential_id, expires_at) VALUES ('${hash}', 'tr1ae-cred', NOW() + interval '3 hours');
    DELETE FROM trips;`);
  const [ann, bob, cy] = psql(`INSERT INTO household_members (display_name, pin_color) VALUES ('ZQNP Ann', 'teal'), ('ZQNP Bob', 'gold'), ('ZQNP Cy', 'pink') RETURNING id`).split('\n').map(Number);
  return { token, ann, bob, cy };
}

/** The five items of the seed, made afresh (the last viewport's removed first). */
function seedItems(w) {
  psql(`DELETE FROM trips; UPDATE household_members SET display_name = 'ZQNP Cy' WHERE id = ${w.cy};`);
  const mk = (name, precision, start, went) => Number(psql(
    `INSERT INTO trips (name, precision, start_text, end_text, went) VALUES ('${name}', ${precision === null ? 'NULL' : `'${precision}'`}, ${start === null ? 'NULL' : `'${start}'`}, ${start === null ? 'NULL' : `'${start}'`}, ${went}) RETURNING id`));
  const A = mk('ZQNP A', 'year', '2084', true);
  const B = mk('ZQNP B', 'month', '2086-05', true);
  const C = mk('ZQNP C', null, null, false);
  const D = mk('ZQNP D', 'day', '2087-03-10', false);
  const E = mk('ZQNP E', 'day', '2088-01-15', false);
  psql(`
    INSERT INTO trip_places (trip_id, place_kind, place_code) VALUES
      (${A}, 'country', 'NZ'), (${B}, 'country', 'NZ'), (${B}, 'state', 'WY'), (${C}, 'country', 'IS'),
      (${D}, 'country', 'NZ'), (${D}, 'country', 'IS'), (${D}, 'territory', 'PF'), (${E}, 'territory', 'PF');
    INSERT INTO trip_places (trip_id, place_kind, place_code, place_name, parent_kind, geo_source) VALUES (${D}, 'city', 'VT', 'Zqtown', 'state', 'unresolved');
    INSERT INTO trip_members (trip_id, member_id) VALUES
      (${A}, ${w.ann}), (${B}, ${w.ann}), (${B}, ${w.bob}), (${C}, ${w.cy}), (${D}, ${w.ann}), (${D}, ${w.bob}), (${D}, ${w.cy}), (${E}, ${w.bob});`);
  return { A, B, C, D, E };
}

async function waitFor(url, tries = 180) {
  for (let i = 0; i < tries; i++) {
    try { if ((await fetch(url)).status < 500) return; } catch { /* not up yet */ }
    await sleep(1000);
  }
  throw new Error(`timed out waiting for ${url}`);
}

async function connect() {
  const target = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  let id = 0;
  const pending = new Map();
  ws.addEventListener('message', (e) => {
    const msg = JSON.parse(e.data);
    if (msg.method || !pending.has(msg.id)) return;
    const { ok, fail } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) fail(new Error(msg.error.message)); else ok(msg.result);
  });
  await new Promise((r) => ws.addEventListener('open', r, { once: true }));
  return {
    send: (method, params = {}) => new Promise((ok, fail) => { pending.set(++id, { ok, fail }); ws.send(JSON.stringify({ id, method, params })); }),
    close: () => ws.close(),
  };
}

const SIZES = {
  desktop: { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false },
  phone: { width: 390, height: 844, deviceScaleFactor: 2, mobile: true },
};
const HIDE_DEV = `(() => { const s = document.createElement('style'); s.textContent = 'nextjs-portal{display:none!important}'; document.head.append(s); })()`;
const RECORDER = `(() => {
  const real = window.fetch.bind(window);
  window.__rec = [];
  window.fetch = async (input, init = {}) => {
    const url = new URL(typeof input === 'string' ? input : input.url, location.href);
    if (url.pathname.startsWith('/api/v1/trips')) {
      const method = (init.method || 'GET').toUpperCase();
      let body = null;
      try { body = init.body ? JSON.parse(init.body) : null; } catch { body = String(init.body); }
      window.__rec.push({ method, path: url.pathname, body });
    }
    return real(input, init);
  };
})()`;
/** Every mark on the page as `identity | text`, in document order; a result row's badge is not a mark (see `rows`). */
const MARKS = `[...document.querySelectorAll('[data-new-place]')].filter((e) => !e.closest('[data-place-results]')).map((e) => e.getAttribute('data-new-place') + ' | ' + e.innerText.trim())`;
/** The four marks of D at its seeded date (SPEC, PR-2), in the Places box's line order. */
const D_MARKS = (cy) => ['country:IS | New for ZQNP Ann, ZQNP Bob', `country:NZ | New for ${cy}`, 'territory:PF | New', 'state:VT | New state'];
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

async function check(size, w) {
  const phone = size === 'phone';
  const it = seedItems(w);
  const page = await connect();
  const js = async (expression) => {
    const { result, exceptionDetails } = await page.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: true });
    if (exceptionDetails) throw new Error(`${expression.slice(0, 80)}: ${exceptionDetails.exception?.description ?? exceptionDetails.text}`);
    return result.value;
  };
  const assert = (id, ok, what, seen) => {
    if (!ok) throw new Error(`${id} ${size}: ${what} — saw ${JSON.stringify(seen)}`);
    checks += 1;
  };
  const say = (id, value) => console.log(`PROBE ${size} ${id} ${JSON.stringify(value)}`);
  const until = async (id, expression, tries = 200) => {
    for (let i = 0; i < tries; i++) { if (await js(expression)) return; await sleep(50); }
    throw new Error(`${id} ${size}: never saw ${expression} — at ${await js('location.href')}: ${await js("document.body ? document.body.innerText.slice(0, 400) : '(no body)'")}`);
  };
  const go = async (path) => {
    await page.send('Page.navigate', { url: `${BASE}${path}` });
    await until(`load ${path}`, `document.readyState === 'complete' && !!document.querySelector('h1')`);
    await sleep(900);
    await js(HIDE_DEV);
  };
  const shoot = async (name) => {
    const { data } = await page.send('Page.captureScreenshot', { format: 'png' });
    const file = join(OUT, `${size}-${name}.png`);
    writeFileSync(file, Buffer.from(data, 'base64'));
    say(`shot ${name}`, file);
  };
  /** PR-8 / PR-9: no sideways scroll, and every mark and summary inside the viewport. */
  const fits = async (id) => {
    const seen = await js(`({ sw: document.documentElement.scrollWidth, iw: window.innerWidth,
      right: Math.max(0, ...[...document.querySelectorAll('[data-new-place], [data-new-summary]')].map((e) => e.getBoundingClientRect().right)),
      n: document.querySelectorAll('[data-new-place], [data-new-summary]').length })`);
    say(`${id} fit`, seen);
    assert(id, seen.sw <= seen.iw, 'no sideways scroll', seen);
    if (phone) assert(id, seen.right <= 390, 'every mark and summary ends inside 390 px', seen);
    return seen;
  };
  const saves = async () => (await js('window.__rec')).filter((r) => r.method !== 'GET');
  const clearRec = () => js('window.__rec.length = 0');
  const click = (sel) => js(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) throw new Error('no ' + ${JSON.stringify(sel)} + ' at ' + location.pathname + ': ' + document.body.innerText.slice(0, 600).replace(/\\s+/g, ' ')); el.click(); return true; })()`);
  const exists = (sel) => js(`!!document.querySelector(${JSON.stringify(sel)})`);
  const KEYS = { Enter: 13, Escape: 27 };
  const key = async (k) => {
    const extra = k === 'Enter' ? { text: '\r' } : {};
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code: k, windowsVirtualKeyCode: KEYS[k], ...extra });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code: k, windowsVirtualKeyCode: KEYS[k] });
    await sleep(150);
  };
  const setValue = (sel, value) => js(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) throw new Error('no ' + ${JSON.stringify(sel)});
    const proto = el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, ${JSON.stringify(value)});
    el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true })); return true; })()`);
  const FIELD = '[data-place-search-field]';
  const search = async (t) => {
    await setValue(FIELD, '');
    await js(`document.querySelector('${FIELD}').focus()`);
    await page.send('Input.insertText', { text: t });
    await sleep(t.trim().length >= 2 ? 1200 : 200);
  };
  /** The result rows: key, kind, the badge (identity and text, or null), height. */
  const rows = () => js(`[...document.querySelectorAll('[data-place-result]')].map((b) => { const m = b.querySelector('[data-new-place]');
    return { key: b.getAttribute('data-place-result'), kind: b.getAttribute('data-place-result-kind'), badge: m ? m.getAttribute('data-new-place') + ' | ' + m.innerText.trim() : null, h: b.getBoundingClientRect().height }; })`);
  const badgeOf = async (k) => (await rows()).find((r) => r.key === k)?.badge ?? null;
  const settle = async () => { await sleep(300); await until('settle', `!document.body.innerText.includes('Saving…')`); await sleep(1500); };
  const marks = () => js(MARKS);
  const form = '[data-form="travel-item"][data-item="new"]';
  const tick = (id) => click(`${form} [data-item-member-toggle="${id}"]`);
  const setMonth = async () => {
    await setValue(`${form} [aria-label="Month — month"]`, '09');
    await setValue(`${form} [aria-label="Month — year"]`, '2087');
    await sleep(150);
  };
  /** PR-9: a mark shares its line with the label before it, and overlaps no date or remove control. */
  const layout = async (id, scope) => {
    const seen = await js(`[...document.querySelectorAll('${scope} [data-new-place]')].filter((m) => !m.closest('[data-place-results]')).map((m) => {
      const prev = m.previousElementSibling; const r = m.getBoundingClientRect(); const p = prev ? prev.getBoundingClientRect() : null;
      const box = (e) => e.getBoundingClientRect();
      const hits = [...m.parentElement.querySelectorAll('button, input')].filter((c) => { const b = box(c); return !(b.right <= r.left || b.left >= r.right || b.bottom <= r.top || b.top >= r.bottom); }).length;
      return { id: m.getAttribute('data-new-place'), top: Math.round(r.top), labelTop: p ? Math.round(p.top) : null, hits }; })`);
    say(`${id} layout`, seen);
    assert(id, seen.length > 0 && seen.every((s) => s.labelTop !== null && Math.abs(s.top - s.labelTop) <= 1), 'each mark on its label line', seen);
    assert(id, seen.every((s) => s.hits === 0), 'no mark overlaps a date or remove control', seen);
  };

  await page.send('Page.enable');
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: RECORDER });
  await page.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await page.send('Emulation.setDeviceMetricsOverride', SIZES[size]);
  await page.send('Emulation.setTouchEmulationEnabled', { enabled: phone, maxTouchPoints: phone ? 5 : 1 });
  await page.send('Emulation.setEmulatedMedia', { features: phone ? [{ name: 'display-mode', value: 'standalone' }] : [] });
  await page.send('Network.setCookie', { name: 'b8_session', value: w.token, domain: '127.0.0.1', path: '/' });

  // ─── PR-1: the list summaries ───
  await go('/travel?tab=all&year=all');
  const summaries = await js(`Object.fromEntries([...document.querySelectorAll('[data-trip-id]')].map((li) => [li.getAttribute('data-trip-id'), li.querySelector('[data-new-summary]')?.innerText.trim() ?? null]))`);
  say('PR-1 summaries', summaries);
  const wantSummary = { [it.A]: 'New: 1 country', [it.B]: 'New: 1 country, 1 state', [it.C]: null, [it.D]: 'New: 3 countries, 1 state', [it.E]: 'New: 1 country' };
  for (const [id, want] of Object.entries(wantSummary)) assert('PR-1', summaries[id] === want, `item ${id} summary`, summaries[id]);
  assert('PR-1', !(await js(`document.querySelector('[data-trip-id="${it.C}"]').innerText.includes('New')`)), 'row C says no New', null);
  if (phone) { await shoot('travel-list-summaries'); await fits('PR-8 /travel'); } else await fits('PR-9 /travel');

  // ─── PR-6: the Add form with nobody ticked ───
  await click('[data-item-add]');
  await until('add form', `!!document.querySelector('${form} ${FIELD}')`);
  await setMonth();
  await search('iceland');
  const pr6Badge = await badgeOf('country:IS');
  await click('[data-place-result="country:IS"]');
  await sleep(200);
  const pr6 = { badge: pr6Badge, marks: await marks(), note: await exists(`${form} [data-no-member-note]`) };
  say('PR-6 no member', pr6);
  assert('PR-6', pr6.badge === null && pr6.marks.length === 0, 'no badge and no mark with nobody ticked', pr6);
  assert('PR-6', pr6.note, 'the no-member note shows once a place is present', pr6);
  await click('[data-item-add]');
  await sleep(200);

  // ─── PR-3: the Add form, ticks, period and picks ───
  await clearRec();
  await click('[data-item-add]');
  await until('add form 2', `!!document.querySelector('${form} ${FIELD}')`);
  await tick(w.ann);
  await setMonth();
  await search('iceland');
  const isBadge = await badgeOf('country:IS');
  await search('zealand');
  const nzBadge = await badgeOf('country:NZ');
  say('PR-3 badges (iceland, zealand)', [isBadge, nzBadge]);
  assert('PR-3', isBadge === 'country:IS | New', 'Iceland row badged New for Ann', isBadge);
  assert('PR-3', nzBadge === null && (await rows()).some((r) => r.key === 'country:NZ'), 'New Zealand row listed with no badge (Ann has been)', nzBadge);
  await search('iceland');
  await click('[data-place-result="country:IS"]');
  await sleep(200);
  const afterPick = { marks: await marks(), saves: await saves() };
  say('PR-3 after pick', afterPick);
  assert('PR-3', same(afterPick.marks, ['country:IS | New']), 'the IS chip is marked New at once', afterPick.marks);
  assert('PR-3', afterPick.saves.length === 0, 'no POST or PATCH', afterPick.saves);
  await tick(w.ann); await tick(w.cy); await sleep(150);
  const forCy = await marks();
  await tick(w.cy); await tick(w.bob); await sleep(150);
  const forBob = await marks();
  say('PR-3 Cy / Bob', [forCy, forBob]);
  assert('PR-3', forCy.length === 0, 'the mark goes for Cy (C cleared IS)', forCy);
  assert('PR-3', same(forBob, ['country:IS | New']), 'the mark returns for Bob', forBob);
  await search('french polynesia');
  const pfBob = await badgeOf('territory:PF');
  await click(`${form} [data-item-field="no-date"]`);
  await sleep(150);
  await search('french polynesia');
  const noDate = { marks: await marks(), pf: await badgeOf('territory:PF') };
  await click(`${form} [data-item-field="no-date"]`);
  await sleep(150);
  await setMonth();
  await search('french polynesia');
  const back = { marks: await marks(), pf: await badgeOf('territory:PF') };
  say('PR-3 No date off/on', { pfBob, noDate, back });
  assert('PR-3', pfBob === 'territory:PF | New', 'PF badged New for Bob (D and E are Upcoming)', pfBob);
  assert('PR-3', noDate.marks.length === 0 && noDate.pf === null, 'No date: every mark and badge gone', noDate);
  assert('PR-3', same(back.marks, ['country:IS | New']) && back.pf === 'territory:PF | New', 'the month again: they return', back);

  // ─── PR-8 / PR-9 on the form with badges and chips, then PR-7's adder rules ───
  if (phone) await fits('PR-8 add form with badges'); else { await fits('PR-9 add form'); await layout('PR-9 add form', form); }
  await search('a');
  const eight = await rows();
  say('PR-8 eight badged rows', eight.map((r) => [r.key, r.badge, Math.round(r.h)]));
  assert('PR-8', eight.length === 8 && eight.every((r) => r.badge !== null && r.badge.endsWith('| New')), 'eight catalog rows, each badged', eight);
  if (phone) await fits('PR-8 adder with eight badged rows'); else await fits('PR-9 adder open');
  await clearRec();
  await search('an');
  const an = await rows();
  await key('Enter');
  await sleep(300);
  const enterSaves = await saves();
  const font = await js(`getComputedStyle(document.querySelector('${FIELD}')).fontSize`);
  say('PR-7 an rows / Enter saves / font', { rows: an.map((r) => [r.key, Math.round(r.h)]), enterSaves, font });
  assert('PR-7', an.length <= 9 && an[an.length - 1].kind === 'new' && an.filter((r) => r.kind !== 'new').length <= 8, 'at most 8 rows plus the typed row', an.length);
  assert('PR-7', enterSaves.filter((s) => s.method === 'POST').length === 0, 'Enter never submits the Add form', enterSaves);
  if (phone) {
    assert('PR-7', an.every((r) => r.h >= 44), 'every row at least 44 px at 390', an.map((r) => r.h));
    assert('PR-7', font === '16px', 'the field is 16 px', font);
  }
  await click('[data-item-add]');
  await sleep(200);

  // ─── PR-2: the item page of D ───
  await go(`/travel/${it.D}`);
  const d = await marks();
  say('PR-2 D marks', d);
  assert('PR-2', same(d, D_MARKS('ZQNP Cy')), 'the four marks of D, one per identity', d);
  if (!phone) { await shoot('item-d-places'); await fits('PR-9 /travel/D'); await layout('PR-9 /travel/D', '[data-item-places]'); }

  // ─── PR-4: "+ Add place" on D ───
  await clearRec();
  await click('[data-item-add-place-open]');
  await until('adder open', `!!document.querySelector('[data-place-adder] ${FIELD}')`);
  await search('japan');
  const jpBadge = await badgeOf('country:JP');
  await click('[data-place-result="country:JP"]');
  // The item page adds a place when the server confirms the whole-list save (TR1w; no optimistic line), so "at once" is
  // measured from the moment the Japan line appears: it must carry its mark in that same render, before any refresh.
  const jpAtOnce = await js(`(async () => { for (let i = 0; i < 400; i++) { const li = [...document.querySelectorAll('[data-item-places] > li')].find((x) => x.innerText.includes('Japan'));
    if (li) return ${MARKS}; await new Promise((r) => requestAnimationFrame(r)); } return null; })()`);
  await settle();
  const jpSaves = await saves();
  const jpSettled = await marks();
  say('PR-4 JP', { jpBadge, jpAtOnce, saves: jpSaves.map((s) => [s.method, s.path]), jpSettled });
  assert('PR-4', jpBadge === 'country:JP | New', 'the Japan row badged New', jpBadge);
  assert('PR-4', jpAtOnce.includes('country:JP | New'), 'the new line marked at once', jpAtOnce);
  assert('PR-4', jpSaves.length === 1 && jpSaves[0].method === 'PATCH', 'exactly one PATCH', jpSaves);
  assert('PR-4', jpSettled.includes('country:JP | New') && jpSettled.length === 5, 'the mark is still there after the refresh', jpSettled);
  // PR-7: Esc with text clears the field and the item page's adder stays open; Esc in the empty field then closes it.
  await search('x');
  await key('Escape');
  const escText = { value: await js(`document.querySelector('${FIELD}').value`), adder: await exists('[data-place-adder]') };
  await key('Escape');
  const escEmpty = { adder: await exists('[data-place-adder]') };
  say('PR-7 Esc with text / Esc empty', [escText, escEmpty]);
  assert('PR-7', escText.value === '' && escText.adder, 'Esc with text clears the field, the adder stays', escText);
  assert('PR-7', !escEmpty.adder, 'Esc in the empty field closes the adder', escEmpty);
  const lineOf = (needle) => js(`[...document.querySelectorAll('[data-item-places] > li')].findIndex((li) => li.innerText.includes(${JSON.stringify(needle)})) + 1`);
  await click(`[data-item-places] > li:nth-child(${await lineOf('Japan')}) [data-place-remove]`);
  await settle();
  const noJp = await marks();
  await click(`[data-item-places] > li:nth-child(${await lineOf('Iceland')}) [data-place-remove]`);
  await sleep(150);
  const noIs = await marks();
  say('PR-4 remove JP / IS', [noJp, noIs]);
  assert('PR-4', same(noJp, D_MARKS('ZQNP Cy')), 'removing Japan takes its mark', noJp);
  assert('PR-4', same(noIs, D_MARKS('ZQNP Cy').slice(1)), 'removing Iceland leaves the other marks unchanged', noIs);
  await settle();
  await click('[data-place-undo-button]');
  await settle();
  const restored = await marks();
  say('PR-4 Undo Iceland', restored);
  assert('PR-4', same(restored, D_MARKS('ZQNP Cy')), 'Undo puts Iceland and its mark back', restored);

  // ─── PR-5: dates applied on D ───
  await click('[data-item-dates]');
  await until('dates panel', `!!document.querySelector('[data-dates-panel]')`);
  await setValue('[data-dates-panel] [data-item-field="precision"]', 'month');
  await sleep(150);
  await setValue('[data-dates-panel] [aria-label="Month — month"]', '06');
  await setValue('[data-dates-panel] [aria-label="Month — year"]', '2085');
  await sleep(150);
  await click('[data-dates-apply]');
  await settle();
  const in2085 = await marks();
  say('PR-5 D in 2085', in2085);
  const want2085 = ['country:IS | New for ZQNP Ann, ZQNP Bob', 'country:NZ | New for ZQNP Bob, ZQNP Cy', 'territory:PF | New', 'state:VT | New state'];
  assert('PR-5', same(in2085, want2085), 'NZ becomes new for Bob and Cy; the rest unchanged', in2085);
  await click('[data-item-dates]');
  await until('dates panel 2', `!!document.querySelector('[data-dates-panel]')`);
  await setValue('[data-dates-panel] [data-item-field="precision"]', 'day');
  await sleep(150);
  await setValue('[data-dates-panel] [aria-label="From"]', '2087-03-10');
  await sleep(150);
  await click('[data-dates-apply]');
  await settle();
  const restoredDate = await marks();
  say('PR-5 D restored', restoredDate);
  assert('PR-5', same(restoredDate, D_MARKS('ZQNP Cy')), "back to PR-2's set", restoredDate);

  // ─── PR-8: a long member name in a subset mark, at 390 ───
  if (phone) {
    psql(`UPDATE household_members SET display_name = '${LONG_CY}' WHERE id = ${w.cy}`);
    await go(`/travel/${it.D}`);
    const long = await marks();
    say('PR-8 long name', long);
    assert('PR-8', same(long, D_MARKS(LONG_CY)), 'the subset mark names the long name', long);
    await fits('PR-8 /travel/D long name');
    psql(`UPDATE household_members SET display_name = 'ZQNP Cy' WHERE id = ${w.cy}`);
  }

  page.close();
  console.log(`PROBE ${size} OK`);
}

let w;
let server;
let chrome;
let profile;
try {
  w = prepareDatabase();
  mkdirSync(OUT, { recursive: true });
  server = spawn('npx', ['next', 'dev', '-H', '127.0.0.1', '-p', String(PORT)], { cwd: WEB, env, stdio: 'ignore', detached: true });
  profile = mkdtempSync(join(tmpdir(), 'tr1ae-chrome-'));
  chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${CDP_PORT}`, `--user-data-dir=${profile}`, '--hide-scrollbars', '--no-first-run', '--no-default-browser-check', 'about:blank'], { stdio: 'ignore' });
  await waitFor(`${BASE}/login`);
  await waitFor(`http://127.0.0.1:${CDP_PORT}/json/version`);
  for (const p of ['/travel', '/travel/1']) await fetch(`${BASE}${p}`, { headers: { cookie: `b8_session=${w.token}` } });
  for (const size of Object.keys(SIZES)) await check(size, w);
  console.log(`PNGs in ${OUT}`);
  if (checks < 40) throw new Error(`only ${checks} checks ran`);
  console.log(`PROBE OK ${checks} checks`);
} catch (error) {
  console.error(`PROBE FAILED ${error.message}`);
  process.exitCode = 1;
} finally {
  chrome?.kill();
  try { process.kill(-server.pid); } catch { server?.kill(); }
  await sleep(1500);
  if (profile) rmSync(profile, { recursive: true, force: true });
  run('dropdb', ['--if-exists', DB]);
}
