#!/usr/bin/env node
// TR1ac — the one "Add a place" search, in a real browser (SPEC.md acceptance #12, "Probe checks" PR-1 to PR-16), at 1440 px
// and at 390 px with touch and the installed-app display mode.
//
//   rm -rf apps/web/.next/dev && node plan/tasks/TR1ac-one-place-search/probe.mjs     (from the repo root)
//
// Adapted from `plan/tasks/TR1w-trip-inline-edit/probe.mjs`: a throwaway database made and dropped by name
// (`b8_tr1ac_screens`, never read from the environment), the demo seed, a minted session, and headless Chrome over its
// DevTools protocol (web port 3199, CDP port 9339). Before any page script runs, a `fetch` wrapper records
// `{ method, path, body }` of every request to `/api/v1/trips`, so each step asserts exactly what its pick sent (or that it
// sent nothing). The city search route is not recorded; the probe waits for its rows by `[data-place-result-kind="city"]`.
//
// FABRICATED DATA ONLY. Members `ZQAC Ann` and `ZQAC Bob`; items, made afresh for each viewport:
//   ZQAC Alpha  upcoming exact days, France, the typed place Zqville inside Japan with a visit date, one city;
//   ZQAC Bravo  no places.
// The one city is a bundled-list city (public gazetteer data, not household data): the probe asks the running server's own
// search for "spring" and seeds the first US-state answer as a list city, so the duplicate-city check (PR-16) can pick it
// again from the list. The first failed assertion throws; the process exits non-zero after cleaning up. Every observation is
// one `PROBE` line for EVIDENCE.md. PNGs go to `TR1AC_SHOTS` or a new temporary directory, never the repo.

import { spawn, execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const WEB = join(ROOT, 'apps/web');
const OUT = process.env.TR1AC_SHOTS ?? mkdtempSync(join(tmpdir(), 'tr1ac-shots-'));
const DB = 'b8_tr1ac_screens';
const PORT = 3199;
const CDP_PORT = 9339;
const BASE = `http://127.0.0.1:${PORT}`;
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const env = { ...process.env, DATABASE_URL: `postgresql://localhost/${DB}`, NEXT_TELEMETRY_DISABLED: '1' };
/** The park tree path of `apps/web/lib/places/pinGlyph.ts` (PIN_TREE_PATH), which the park row must draw. */
const PIN_TREE_PATH = 'M12 1l6 9h-3l5 7h-3l5 8h-8.5v6h-3v-6H2l5-8H4l5-7H6z';
const NEW_TEXT = (t) => `+ Add “${t}” as a new place…`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { stdio: ['ignore', 'ignore', 'inherit'], ...opts });
const psql = (sql) => execFileSync('psql', ['-d', DB, '-v', 'ON_ERROR_STOP=1', '-Atqc', sql], { encoding: 'utf8' }).trim();
const addDays = (day, n) => { const d = new Date(`${day}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
/** The search's fold (placeSearch.ts foldForSearch), for the order checks made on the DOM. */
const fold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/gu, ' ').trim();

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
      VALUES ('tr1ac-cred', '\\x00'::bytea, 0, 'bootstrap', (SELECT id FROM users WHERE is_owner));
    INSERT INTO auth_sessions (token_hash, credential_id, expires_at) VALUES ('${hash}', 'tr1ac-cred', NOW() + interval '3 hours');`);
  const [ann, bob] = psql(`INSERT INTO household_members (display_name, pin_color) VALUES ('ZQAC Ann', 'teal'), ('ZQAC Bob', 'gold') RETURNING id`).split('\n').map(Number);
  return { token, ann, bob, today: psql('SELECT CURRENT_DATE::text') };
}

/** The two fabricated items, made afresh (the last viewport's removed first). `city` is the list city to seed on Alpha. */
function seedItems(w, city) {
  psql(`DELETE FROM trips WHERE name LIKE 'ZQAC %'`);
  const s = addDays(w.today, 30);
  const e = addDays(w.today, 40);
  const A = Number(psql(`INSERT INTO trips (name, precision, start_text, end_text) VALUES ('ZQAC Alpha', 'day', '${s}', '${e}') RETURNING id`));
  const B = Number(psql(`INSERT INTO trips (name) VALUES ('ZQAC Bravo') RETURNING id`));
  // The list key carries latitude and longitude times 100 (the trip_places_city_key_shape rule), so the seeded row holds the
  // same position the server would store for this pick.
  const [, , lat, lon] = city.key.split(':');
  psql(`
    INSERT INTO trip_places (trip_id, place_kind, place_code, place_name, visited_on) VALUES
      (${A}, 'country', 'FR', NULL, NULL), (${A}, 'country', 'JP', 'Zqville', '${addDays(s, 2)}');
    INSERT INTO trip_places (trip_id, place_kind, place_code, place_name, parent_kind, geo_source, city_key, lat, lon)
      VALUES (${A}, 'city', '${city.code}', '${city.name.replace(/'/g, "''")}', 'state', 'list', '${city.key}', ${Number(lat) / 100}, ${Number(lon) / 100});
    INSERT INTO trip_members (trip_id, member_id) VALUES (${A}, ${w.ann}), (${B}, ${w.bob});`);
  return { A, B, s, e };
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

async function check(size, w, city) {
  const phone = size === 'phone';
  const it = seedItems(w, city);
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
  const width = async (id) => {
    const sw = await js('document.documentElement.scrollWidth');
    say(`${id} scrollWidth`, sw);
    if (phone) assert(id, sw <= 390, 'no sideways scroll at 390 px', sw);
  };
  const saves = async () => (await js('window.__rec')).filter((r) => r.method !== 'GET');
  const clearRec = () => js('window.__rec.length = 0');
  const click = (sel) => js(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) throw new Error('no ' + ${JSON.stringify(sel)} + ' at ' + location.pathname + ': ' + document.body.innerText.slice(0, 600).replace(/\\s+/g, ' ')); el.click(); return true; })()`);
  const exists = (sel) => js(`!!document.querySelector(${JSON.stringify(sel)})`);
  const text = (sel) => js(`document.querySelector(${JSON.stringify(sel)})?.innerText.replace(/\\s+/g, ' ').trim() ?? null`);
  const KEYS = { Enter: 13, Escape: 27, ArrowDown: 40, ArrowUp: 38 };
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
  /** Empties the field, focuses it and types `t` as key input, then waits for the list (or its absence) to settle. */
  const search = async (t) => {
    await setValue(FIELD, '');
    await js(`document.querySelector('${FIELD}').focus()`);
    await page.send('Input.insertText', { text: t });
    // From two characters the city search is asked after a 250 ms pause; wait for its answer to land, so a step never acts
    // on the list as it was before the city rows arrived (the highlight stays on its row by key when they do, R4).
    await sleep(t.trim().length >= 2 ? 1200 : 200);
  };
  /** The rows in DOM order: key, kind, name text, word text, icon slot text, height. */
  const rows = () => js(`[...document.querySelectorAll('[data-place-result]')].map((b) => ({
    key: b.getAttribute('data-place-result'), kind: b.getAttribute('data-place-result-kind'), id: b.id, selected: b.getAttribute('aria-selected'),
    icon: b.children[0].innerText, iconHidden: b.children[0].getAttribute('aria-hidden'), name: b.children[1].innerText,
    word: b.children[2] ? b.children[2].innerText : null, h: b.getBoundingClientRect().height }))`);
  const fieldState = () => js(`(() => { const f = document.querySelector('${FIELD}'); return { value: f.value, focused: document.activeElement === f, list: !!document.querySelector('[data-place-results]'), activedescendant: f.getAttribute('aria-activedescendant') }; })()`);
  const settle = async () => { await sleep(300); await until('settle', `!document.body.innerText.includes('Saving…')`); await sleep(1200); };
  /** PR-1: one field, its label, and none of the old controls inside the adder. */
  const adderShape = async (id) => {
    const seen = await js(`(() => { const a = document.querySelector('[data-place-search]');
      return { fields: document.querySelectorAll('${FIELD}').length, label: a?.querySelector('label')?.innerText ?? null, selects: a ? a.querySelectorAll('select').length : -1,
        what: document.querySelectorAll('[data-place-what]').length, mode: document.querySelectorAll('[data-plan-mode]').length,
        addPlace: a ? [...a.querySelectorAll('button')].filter((b) => b.innerText.trim() === 'Add place').length : -1 }; })()`);
    say(`${id} adder`, seen);
    assert(id, seen.fields === 1 && seen.label === 'Add a place' && seen.selects === 0 && seen.what === 0 && seen.mode === 0 && seen.addPlace === 0, 'one labelled field, no select, no old switch, no Add place button', seen);
  };

  await page.send('Page.enable');
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: RECORDER });
  await page.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await page.send('Emulation.setDeviceMetricsOverride', SIZES[size]);
  await page.send('Emulation.setTouchEmulationEnabled', { enabled: phone, maxTouchPoints: phone ? 5 : 1 });
  await page.send('Emulation.setEmulatedMedia', { features: phone ? [{ name: 'display-mode', value: 'standalone' }] : [] });
  await page.send('Network.setCookie', { name: 'b8_session', value: w.token, domain: '127.0.0.1', path: '/' });

  // ─── The Add form on /travel ───
  await go('/travel');
  await click('[data-item-add]');
  await until('add form', `!!document.querySelector('[data-form="travel-item"][data-item="new"] ${FIELD}')`);
  await adderShape('PR-1 add form');

  // PR-2
  await search('fra');
  let r = await rows();
  say('PR-2 fra rows', r.map((x) => [x.key, x.word, x.icon]));
  assert('PR-2', r[0]?.key === 'country:FR' && r[0].word === 'Country' && r[0].icon === '\u{1F1EB}\u{1F1F7}' && r[0].iconHidden === 'true', 'first row France, word Country, its flag', r[0]);
  const strengthOrder = (list, q) => {
    const s = list.filter((x) => x.kind !== 'new').map((x) => (fold(x.name).startsWith(q) ? 0 : 1));
    return s.every((v, i) => i === 0 || s[i - 1] <= v);
  };
  assert('PR-2', strengthOrder(r, 'fra'), 'no strength-1 row before a strength-0 row', r.map((x) => x.name));

  // PR-3
  await search('curacao');
  r = await rows();
  say('PR-3 curacao rows', r.map((x) => [x.key, x.word]));
  assert('PR-3', r.some((x) => x.key === 'territory:CW' && x.word === 'Country' && x.kind === 'country'), 'a territory:CW row worded Country', r);

  // PR-4
  await search('yose');
  r = await rows();
  const tree = await js(`document.querySelector('[data-place-result="park:yose"] svg[data-park-tree] path')?.getAttribute('d') ?? null`);
  say('PR-4 yose rows, tree path', [r.map((x) => [x.key, x.word]), tree]);
  assert('PR-4', r.some((x) => x.key === 'park:yose' && x.word === 'National park') && tree === PIN_TREE_PATH, 'park:yose with the PIN_TREE_PATH tree, word National park', [r, tree]);
  await search('illinois');
  r = await rows();
  say('PR-4 illinois rows', r.map((x) => [x.key, x.word]));
  assert('PR-4', r.some((x) => x.key === 'state:IL' && x.word === 'US state'), 'state:IL worded US state', r);

  // PR-5 (and negative control 8: type "spr" then "ing" quickly; every city row shown must match the final text)
  await search('spr');
  await page.send('Input.insertText', { text: 'ing' });
  await until('PR-5 cities', `!!document.querySelector('[data-place-result-kind="city"]')`);
  await sleep(400);
  r = await rows();
  const results = r.filter((x) => x.kind !== 'new');
  const cities = r.filter((x) => x.kind === 'city');
  say('PR-5 spring rows', r.map((x) => [x.key, x.word, x.icon, x.name]));
  assert('PR-5', cities.length > 0 && cities.every((x) => x.word === 'City' && x.icon !== ''), 'city rows worded City with the parent flag', cities);
  assert('PR-5', results.length <= 8 && r[r.length - 1].kind === 'new', 'at most 8 result rows, the new row last', r.length);
  assert('PR-5', cities.every((x) => fold(x.name).includes('spring')), 'every city row answers the final text', cities.map((x) => x.name));
  const rank = results.map((x) => (fold(x.name).startsWith('spring') ? 0 : 1) * 2 + (x.kind === 'city' ? 1 : 0));
  assert('PR-5', rank.every((v, i) => i === 0 || rank[i - 1] <= v), 'catalog rows of a strength before city rows of that strength', rank);

  // PR-12
  await search('j');
  r = await rows();
  say('PR-12 j rows', r.map((x) => x.key));
  assert('PR-12', r.length > 0 && !r.some((x) => x.kind === 'new'), 'one character: catalog rows, no new row', r.length);
  await search('jp');
  r = await rows();
  say('PR-12 jp last row', r[r.length - 1]);
  assert('PR-12', r.length > 0 && r[r.length - 1].kind === 'new' && r[r.length - 1].name === NEW_TEXT('jp'), 'two characters: the new row is last', r[r.length - 1]);

  // PR-14 / PR-15 on the open list
  await search('an');
  r = await rows();
  const fieldFont = await js(`getComputedStyle(document.querySelector('${FIELD}')).fontSize`);
  const listPos = await js(`getComputedStyle(document.querySelector('[data-place-results]')).position`);
  say('PR-14/15 an rows (count, heights), field font, list position', [r.length, r.map((x) => Math.round(x.h)), fieldFont, listPos]);
  assert('PR-14/15', r.filter((x) => x.kind !== 'new').length === 8 && r[r.length - 1].kind === 'new', '8 result rows and the new row', r.length);
  if (phone) {
    assert('PR-14', r.every((x) => x.h >= 44), 'every row at least 44 px at 390', r.map((x) => x.h));
    assert('PR-14', fieldFont === '16px', 'the field is 16 px', fieldFont);
    await width('PR-14 list open');
    await shoot('add-form-results');
  } else {
    assert('PR-15', r.every((x) => x.h >= 28) && listPos === 'static', 'rows at least 28 px and the list in the flow', [r.map((x) => x.h), listPos]);
  }
  if (phone) {
    await search('Zq'.repeat(30));
    const long = await fieldState();
    say('PR-14 60-character query length', long.value.length);
    assert('PR-14', long.value.length === 60, 'a 60-character query is kept', long.value.length);
    await width('PR-14 60 characters');
  }

  // PR-9: Enter in the Add form picks, never submits
  const chipsBefore = await js(`[...document.querySelectorAll('[data-item-places-edit] > li')].map((li) => li.innerText.replace(/\\s+/g, ' ').trim())`);
  const urlBefore = await js('location.href');
  await clearRec();
  await search('jap');
  await key('Enter');
  await sleep(600);
  const after9 = {
    saves: (await saves()).length, url: await js('location.href'), open: await exists('[data-form="travel-item"][data-item="new"]'),
    chips: await js(`[...document.querySelectorAll('[data-item-places-edit] > li')].map((li) => li.innerText.replace(/\\s+/g, ' ').trim())`),
    field: await fieldState(),
  };
  say('PR-9 Enter in the Add form', { chipsBefore, ...after9 });
  assert('PR-9', after9.saves === 0 && after9.url === urlBefore && after9.open, 'no POST, the URL unchanged, the form still open', after9);
  assert('PR-9', after9.chips.length === chipsBefore.length + 1 && after9.chips.some((c) => c.includes('Japan')) && after9.field.value === '' && after9.field.focused, 'Japan became a chip; the field emptied and kept focus', after9);

  // ─── The item page ───
  await go(`/travel/${it.A}`);
  await click('[data-item-add-place-open]');
  await until('adder open', `!!document.querySelector('[data-place-adder] ${FIELD}')`);
  await adderShape('PR-1 item page');

  // PR-6
  await clearRec();
  await search('germ');
  await click('[data-place-result="country:DE"]');
  await settle();
  let s = await saves();
  const body6 = s[0]?.body;
  const st6 = await fieldState();
  say('PR-6 pick DE', { saves: s.map((x) => [x.method, x.path, x.body]), field: st6 });
  assert('PR-6', s.length === 1 && s[0].method === 'PATCH' && s[0].path === `/api/v1/trips/${it.A}`, 'exactly one PATCH to the item', s);
  const keys6 = (body6?.places ?? []).map((p) => `${p.kind}:${p.code}:${p.name ?? ''}`).sort();
  assert('PR-6', JSON.stringify(keys6) === JSON.stringify(['country:DE:', 'country:FR:', 'country:JP:Zqville']), 'places = FR, Zqville in JP, plus DE', keys6);
  assert('PR-6', body6.places.filter((p) => 'name' in p).map((p) => p.name).join() === 'Zqville' && !('name' in body6.places.find((p) => p.code === 'DE')), 'no name key but the seeded Zqville', body6.places);
  assert('PR-6', st6.value === '' && st6.focused && !st6.list, 'field empty, focused, no list', st6);
  const allSaves = [...s];

  // PR-7
  await clearRec();
  await search('france');
  await click('[data-place-result="country:FR"]');
  await sleep(500);
  const st7 = { saves: (await saves()).length, refused: await js(`document.querySelector('[data-place-search]').innerText.includes('That place is already on this item.')`), field: await fieldState() };
  say('PR-7 FR again', st7);
  assert('PR-7', st7.saves === 0 && st7.refused && st7.field.value === 'france', 'no PATCH, the sentence, the text kept', st7);

  // PR-16
  await clearRec();
  await search(city.name);
  await until('PR-16 city row', `!!document.querySelector('[data-place-result="city:${city.key}"]')`);
  await click(`[data-place-result="city:${city.key}"]`);
  await sleep(500);
  const st16 = { saves: (await saves()).length, refused: await js(`document.querySelector('[data-place-search]').innerText.includes('That city is already on this item.')`) };
  say('PR-16 seeded city again', st16);
  assert('PR-16', st16.saves === 0 && st16.refused, 'no PATCH and the city sentence', st16);

  // PR-8
  await clearRec();
  await search('jap');
  await until('PR-8 cities', `!!document.querySelector('[data-place-result-kind="city"]')`);
  r = await rows();
  let st = await fieldState();
  say('PR-8 jap rows, activedescendant', [r.map((x) => [x.key, x.selected]), st.activedescendant]);
  assert('PR-8', r.length >= 2 && r[0].selected === 'true' && r.slice(1).every((x) => x.selected === 'false') && st.activedescendant === r[0].id, 'the first row highlighted and named by the field', [r, st]);
  await key('ArrowDown');
  r = await rows(); st = await fieldState();
  assert('PR-8', r[1].selected === 'true' && st.activedescendant === r[1].id && r[0].selected === 'false', 'ArrowDown moves to the second row', [r, st]);
  await key('ArrowUp');
  r = await rows(); st = await fieldState();
  assert('PR-8', r[0].selected === 'true' && st.activedescendant === r[0].id, 'ArrowUp back to the first', [r, st]);
  await key('ArrowUp');
  r = await rows(); st = await fieldState();
  assert('PR-8', r[0].selected === 'true' && st.activedescendant === r[0].id && st.value === 'jap', 'ArrowUp again stays on the first', [r, st]);
  const first8 = r[0].key;
  await key('Enter');
  await settle();
  s = await saves();
  say('PR-8 Enter', { first: first8, saves: s.map((x) => [x.method, x.body]) });
  assert('PR-8', s.length === 1 && s[0].method === 'PATCH' && s[0].body.places.some((p) => `country:${p.code}` === first8 && !('name' in p)), 'Enter added the highlighted row (one PATCH)', s);
  allSaves.push(...s);

  // PR-10
  await search('x');
  await key('Escape');
  const st10a = { field: await fieldState(), adder: await exists('[data-place-adder]') };
  await key('Escape');
  const st10b = { adder: await exists('[data-place-adder]') };
  say('PR-10 Esc with text / Esc empty', [st10a, st10b]);
  assert('PR-10', st10a.field.value === '' && st10a.adder, 'Esc with text clears and the adder stays', st10a);
  assert('PR-10', !st10b.adder, 'Esc in the empty field closes the adder', st10b);

  // PR-11
  await click('[data-item-add-place-open]');
  await until('adder open 2', `!!document.querySelector('[data-place-adder] ${FIELD}')`);
  await clearRec();
  await search('Zqtown');
  r = await rows();
  say('PR-11 Zqtown last row', r[r.length - 1]);
  assert('PR-11', r[r.length - 1]?.kind === 'new' && r[r.length - 1].name === NEW_TEXT('Zqtown') && r[r.length - 1].word === null, 'the new row, exact text, no word', r[r.length - 1]);
  await click('[data-place-result="new"]');
  await until('PR-11 panel', `!!document.querySelector('[data-city-typed]')`);
  const town = await js(`document.querySelector('[data-city-field="name"]').value`);
  await click('[data-city-add-typed]');
  await sleep(200);
  const noCountry = await text('[data-city-typed]');
  await setValue('[data-city-field="country"]', 'US');
  await sleep(200);
  const stateShown = await exists('[data-city-field="state"]');
  await click('[data-city-add-typed]');
  await sleep(200);
  const noState = await text('[data-city-typed]');
  say('PR-11 panel (town, sentences, state select)', [town, noCountry.includes('Choose its country.'), noState.includes('Choose its US state.'), stateShown]);
  assert('PR-11', town === 'Zqtown' && noCountry.includes('Choose its country.') && stateShown && noState.includes('Choose its US state.'), 'prefilled town, the two sentences, the state select for US', [town, noCountry, noState, stateShown]);
  if (phone) await width('PR-14 typed panel open');
  else await shoot('item-typed-panel');
  await setValue('[data-city-field="state"]', 'IL');
  await click('[data-city-add-typed]');
  await settle();
  s = await saves();
  const added = s[0]?.body?.cities?.find((c) => c.name === 'Zqtown');
  const st11 = { panel: await exists('[data-city-typed]'), field: await fieldState() };
  say('PR-11 Add town', { saves: s.map((x) => [x.method, x.body]), added, ...st11 });
  // Every entry of the whole-list save carries its visit date (`visitedOn`, inlineEdit.ts); the rest must be exactly the
  // typed town with its state, and no list key.
  const { visitedOn: _date, ...addedShape } = added ?? {};
  assert('PR-11', s.length === 1 && s[0].method === 'PATCH' && JSON.stringify(addedShape) === JSON.stringify({ parentKind: 'state', code: 'IL', name: 'Zqtown' }) && !('listKey' in (added ?? {})), 'one PATCH whose cities gained the typed town, no listKey', s);
  assert('PR-11', !st11.panel && st11.field.value === '' && st11.field.focused, 'panel and field cleared, focus back on the field', st11);
  allSaves.push(...s);
  await search('Zqtown');
  await click('[data-place-result="new"]');
  await until('PR-11 panel again', `!!document.querySelector('[data-city-typed]')`);
  await js(`document.querySelector('${FIELD}').focus()`);
  await page.send('Input.insertText', { text: 'x' });
  await sleep(200);
  const closed = !(await exists('[data-city-typed]'));
  say('PR-11 editing the search closes the panel', closed);
  assert('PR-11', closed, 'one more character in the search closes the panel', closed);

  // PR-13
  const named = allSaves.flatMap((x) => (x.body?.places ?? []).filter((p) => 'name' in p).map((p) => p.name));
  say('PR-13 names across PR-6 to PR-11', named);
  assert('PR-13', named.length > 0 && named.every((n) => n === 'Zqville'), 'no places entry gained a name but Zqville', named);
  await setValue(FIELD, '');
  await key('Escape');
  await go(`/travel/${it.A}`);
  const zqIndex = await js(`[...document.querySelectorAll('[data-item-places] > li')].findIndex((li) => li.innerText.includes('Zqville'))`);
  assert('PR-13', zqIndex >= 0, 'the typed place Zqville still shows', zqIndex);
  const zqSel = `[data-item-places] > li:nth-child(${zqIndex + 1})`;
  await clearRec();
  await click(`${zqSel} [data-place-date-edit], ${zqSel} [data-place-date-add]`);
  await until('PR-13 date field', `!!document.querySelector('[data-place-date-field]')`);
  await setValue('[data-place-date-field]', addDays(it.s, 4));
  await key('Enter');
  await settle();
  s = await saves();
  const zq = s[0]?.body?.places?.find((p) => p.name === 'Zqville');
  say('PR-13 Zqville date', s.map((x) => x.body));
  assert('PR-13', s.length === 1 && zq?.visitedOn === addDays(it.s, 4), 'the date works (one PATCH)', s);
  await clearRec();
  const zqIndex2 = await js(`[...document.querySelectorAll('[data-item-places] > li')].findIndex((li) => li.innerText.includes('Zqville'))`);
  await click(`[data-item-places] > li:nth-child(${zqIndex2 + 1}) [data-place-remove]`);
  await until('PR-13 undo', `!!document.querySelector('[data-place-undo]')`);
  s = await saves();
  say('PR-13 Zqville remove', { saves: s.map((x) => x.body), undo: await text('[data-place-undo]') });
  assert('PR-13', s.length === 1 && !s[0].body.places.some((p) => p.name === 'Zqville') && (await text('[data-place-undo]')).includes('Undo'), 'the × removes it (one PATCH) and Undo shows', s);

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
  profile = mkdtempSync(join(tmpdir(), 'tr1ac-chrome-'));
  chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${CDP_PORT}`, `--user-data-dir=${profile}`, '--hide-scrollbars', '--no-first-run', '--no-default-browser-check', 'about:blank'], { stdio: 'ignore' });
  await waitFor(`${BASE}/login`);
  await waitFor(`http://127.0.0.1:${CDP_PORT}/json/version`);
  for (const p of ['/travel', '/travel/1']) await fetch(`${BASE}${p}`, { headers: { cookie: `b8_session=${w.token}` } });
  // The list city to seed: the server's own first US-state answer for "spring" (see the header).
  const answer = await (await fetch(`${BASE}/api/v1/travel/cities/search?q=spring`, { headers: { cookie: `b8_session=${w.token}` } })).json();
  const city = answer?.data?.cities?.find((c) => c.parentKind === 'state' && /^s:[A-Z]{2}:-?\d+:-?\d+$/.test(c.key));
  if (!city) throw new Error(`no US-state city for "spring" from the search: ${JSON.stringify(answer).slice(0, 300)}`);
  console.log(`PROBE seed city ${JSON.stringify(city)}`);
  for (const size of Object.keys(SIZES)) await check(size, w, city);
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
