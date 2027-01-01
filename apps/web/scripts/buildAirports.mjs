#!/usr/bin/env node
// Travel (TR1at, plan/tasks/TR1at-trip-flights/SPEC.md AP1 to AP5) — THE AIRPORT GENERATOR. Writes
// `lib/travel/airportData.ts`, the offline table of airports a flight's Route stops are placed from, out of one committed
// extract of OurAirports (`scripts/data/ourAirports.json`), which is itself cut from a raw `airports.csv` downloaded ONCE
// at a pinned commit (public domain; provenance, hashes and the rebuild command in `lib/travel/AIRPORT_SOURCES.md`):
//
//   node apps/web/scripts/buildAirports.mjs --extract <raw airports.csv>
//                                  refuse unless the raw file's sha256 is the one recorded in AIRPORT_SOURCES.md, then
//                                  rewrite scripts/data/ourAirports.json from it
//   node apps/web/scripts/buildAirports.mjs
//                                  write lib/travel/airportData.ts from the committed extract
//   node apps/web/scripts/buildAirports.mjs --check
//                                  regenerate airportData.ts in memory and fail on any byte of difference, and fail when
//                                  the extract's sha256 or row count is not the one recorded in AIRPORT_SOURCES.md
//
// ─── WHY A COMMITTED EXTRACT, not a lookup at runtime ───────────────────────────────────────────
//
// A flight stores three-letter codes only, and the Route needs a point for each. No request may leave the server for it (the
// spec's non-goals: no runtime network call, no new dependency), so the points ship with the app as a generated module, and
// this script makes no network call of any kind: the one download is the implementer's, by hand, recorded in the sources
// file, and `--extract` refuses any raw file whose hash differs from the recorded one, so a swapped or re-downloaded file
// cannot slip in unnoticed. `--check` is how a hand edit of either output is caught.
//
// ─── WHICH ROWS (AP2) ───────────────────────────────────────────────────────────────────────────
//
// A row is kept when its `type` is `large_airport` or `medium_airport` (small fields, heliports, seaplane bases, balloon ports
// and closed airports are not where a household's airline flight lands), its `iata_code` trimmed is exactly three upper-case
// letters (a lower-case or two-letter code is dropped, not repaired: repairing would be a guess), both coordinates are
// finite numbers in range (an EMPTY cell is not read as 0: `Number('')` is 0, so the text is matched first), and its
// `iso_country` is two upper-case letters. Two kept rows with one code: the `large_airport` wins; two of the same type stop
// the generator with both row ids named, so no silent choice is ever made. Each coordinate is rounded ONCE, here, to 4
// decimals (about 11 m), and the output is sorted by code, so two runs over one input are byte-identical.
//
// ─── THE CSV ────────────────────────────────────────────────────────────────────────────────────
//
// OurAirports quotes any field holding a comma or a quote ("Paris (Roissy-en-France, Val-d'Oise)"), so a naive split on
// commas would shift every later column of such a row. `parseCsv` is a small RFC 4180 reader: quoted fields, doubled quotes
// inside them, commas and newlines inside quotes, CRLF or LF line ends. The header row names the columns; a missing column
// stops the generator.
//
// The pure functions are exported for `lib/travel/airportLookup.test.ts` (TRF-A5 to TRF-A10), which runs them on fabricated
// CSV text; the file only writes anything when it is run as a script.

import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..');
const EXTRACT = join(WEB, 'scripts/data/ourAirports.json');
const MODULE_OUT = join(WEB, 'lib/travel/airportData.ts');
const SOURCES = join(WEB, 'lib/travel/AIRPORT_SOURCES.md');

const KEPT_TYPES = new Set(['large_airport', 'medium_airport']);
const COLUMNS = ['id', 'type', 'name', 'latitude_deg', 'longitude_deg', 'iso_country', 'municipality', 'iata_code'];
const NUMBER_TEXT = /^-?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?$/;

/** sha256 of a text or buffer, as lower-case hex. */
export function sha256(data) {
  return createHash('sha256').update(data).digest('hex');
}

/** The rows of a CSV text as arrays of strings (RFC 4180: quoted fields, doubled quotes, separators and newlines inside quotes). */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  let i = 0;
  // A leading byte-order mark is not part of the first column's name.
  if (text.charCodeAt(0) === 0xfeff) i = 1;
  for (; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else quoted = false;
      } else field += ch;
      continue;
    }
    if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      field = '';
      rows.push(row);
      row = [];
    } else field += ch;
  }
  if (field !== '' || row.length > 0) { row.push(field); rows.push(row); }
  return rows;
}

/** A coordinate cell as a number, or null when it is empty, not a plain number, not finite or outside `limit`. */
function coordinate(cell, limit) {
  const t = cell.trim();
  if (!NUMBER_TEXT.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) && Math.abs(n) <= limit ? n : null;
}

/** Rounded once to 4 decimals, with no negative zero. */
export function round4(x) {
  const r = Math.round(x * 1e4) / 1e4;
  return r === 0 ? 0 : r;
}

/**
 * The kept airports of a raw `airports.csv` text (AP2), sorted by code: `{ code, name, city, country, lat, lon }` each.
 * Throws naming both row ids when two kept rows of the same type share a code, and naming the column when one is missing.
 */
export function extractAirports(csvText) {
  const [header, ...body] = parseCsv(csvText);
  if (header === undefined) throw new Error('the CSV has no header row');
  const at = {};
  for (const c of COLUMNS) {
    const i = header.indexOf(c);
    if (i === -1) throw new Error(`the CSV has no ${c} column`);
    at[c] = i;
  }
  const byCode = new Map();
  for (const cells of body) {
    if (cells.length === 1 && cells[0] === '') continue;
    const type = cells[at.type] ?? '';
    if (!KEPT_TYPES.has(type)) continue;
    const code = (cells[at.iata_code] ?? '').trim();
    if (!/^[A-Z]{3}$/.test(code)) continue;
    const lat = coordinate(cells[at.latitude_deg] ?? '', 90);
    const lon = coordinate(cells[at.longitude_deg] ?? '', 180);
    if (lat === null || lon === null) continue;
    const country = (cells[at.iso_country] ?? '').trim();
    if (!/^[A-Z]{2}$/.test(country)) continue;
    const city = (cells[at.municipality] ?? '').trim();
    const row = {
      id: (cells[at.id] ?? '').trim(),
      type,
      record: { code, name: (cells[at.name] ?? '').trim(), city: city === '' ? null : city, country, lat: round4(lat), lon: round4(lon) },
    };
    const held = byCode.get(code);
    if (held === undefined) { byCode.set(code, row); continue; }
    if (held.type === row.type) {
      throw new Error(`two ${type} rows share the code ${code}: ids ${held.id} and ${row.id}; resolve it by hand in this script, never silently`);
    }
    if (row.type === 'large_airport') byCode.set(code, row);
  }
  return [...byCode.keys()].sort().map((code) => byCode.get(code).record);
}

/** The committed extract's text: one record per line, so a rebuild's diff reads row by row. */
export function extractText(records) {
  return `[\n${records.map((r) => JSON.stringify(r)).join(',\n')}\n]\n`;
}

/** The generated module's text from the extract's records. */
export function moduleText(records) {
  const lines = [
    '// GENERATED by apps/web/scripts/buildAirports.mjs from scripts/data/ourAirports.json (OurAirports, public domain; see',
    '// lib/travel/AIRPORT_SOURCES.md). DO NOT EDIT BY HAND: rerun the script, and `--check` proves this file is current.',
    '//',
    '// Large and medium airports with an IATA code, sorted by code: [code, name, city or null, ISO country, lat, lon], each',
    '// coordinate rounded once to 4 decimals. Read ONLY through `airportLookup.ts`, which is server-only, so this table never',
    '// reaches a client bundle or a page.',
    '',
    'export type AirportRecord = readonly [code: string, name: string, city: string | null, country: string, lat: number, lon: number];',
    '',
    `export const AIRPORT_COUNT = ${records.length};`,
    '',
    'export const AIRPORT_ROWS: readonly AirportRecord[] = [',
    ...records.map((r) => `${JSON.stringify([r.code, r.name, r.city, r.country, r.lat, r.lon])},`),
    '];',
    '',
  ];
  return lines.join('\n');
}

/** The values recorded in AIRPORT_SOURCES.md: raw sha256, extract sha256 and row count (null where a line is missing). */
export function recordedValues(markdown) {
  const hex = (label) => markdown.match(new RegExp(`^- ${label} sha256: ([0-9a-f]{64})$`, 'm'))?.[1] ?? null;
  const rows = markdown.match(/^- rows: (\d+)$/m)?.[1];
  return { raw: hex('raw file'), extract: hex('extract'), rows: rows === undefined ? null : Number(rows) };
}

/**
 * What `--check` finds wrong, as sentences (empty when everything is current): `data` (the text of airportData.ts as
 * committed) differs from a fresh generation of the extract, the extract's sha256 is not the recorded one, or its row count
 * is not the recorded one.
 */
export function checkProblems({ extract, data, sources }) {
  const problems = [];
  const records = JSON.parse(extract);
  if (data !== moduleText(records)) problems.push('lib/travel/airportData.ts differs from a fresh generation of the extract; rerun without --check and review the diff');
  const recorded = recordedValues(sources);
  if (recorded.extract === null || sha256(extract) !== recorded.extract) problems.push('scripts/data/ourAirports.json does not have the extract sha256 recorded in AIRPORT_SOURCES.md');
  if (recorded.rows === null || records.length !== recorded.rows) problems.push('scripts/data/ourAirports.json does not have the row count recorded in AIRPORT_SOURCES.md');
  return problems;
}

function fail(message) {
  console.error(`buildAirports: ${message}`);
  process.exit(1);
}

function main(argv) {
  const mode = argv[2];
  if (mode === '--extract') {
    const rawPath = argv[3];
    if (!rawPath) fail('--extract needs the path of the raw airports.csv');
    const raw = readFileSync(resolve(rawPath));
    const recorded = recordedValues(readFileSync(SOURCES, 'utf8'));
    if (recorded.raw === null) fail('AIRPORT_SOURCES.md records no raw file sha256; record the pinned download first');
    if (sha256(raw) !== recorded.raw) fail('the raw file is not the one recorded in AIRPORT_SOURCES.md (sha256 differs)');
    const records = extractAirports(raw.toString('utf8'));
    const text = extractText(records);
    writeFileSync(EXTRACT, text);
    const counts = records.length;
    console.log(`buildAirports: wrote scripts/data/ourAirports.json (${counts} rows, ${Buffer.byteLength(text)} bytes, sha256 ${sha256(text)})`);
    return;
  }
  const extract = readFileSync(EXTRACT, 'utf8');
  if (mode === '--check') {
    let data = '';
    try { data = readFileSync(MODULE_OUT, 'utf8'); } catch { /* missing: reported as a difference */ }
    const problems = checkProblems({ extract, data, sources: readFileSync(SOURCES, 'utf8') });
    if (problems.length > 0) fail(problems.join('; '));
    console.log(`buildAirports: airportData.ts matches a fresh generation (${JSON.parse(extract).length} rows, ${Buffer.byteLength(data)} bytes); extract sha256 ${sha256(extract)} as recorded`);
    return;
  }
  if (mode !== undefined) fail(`unknown mode ${mode}`);
  const text = moduleText(JSON.parse(extract));
  writeFileSync(MODULE_OUT, text);
  console.log(`buildAirports: wrote lib/travel/airportData.ts (${JSON.parse(extract).length} rows, ${Buffer.byteLength(text)} bytes)`);
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main(process.argv);
