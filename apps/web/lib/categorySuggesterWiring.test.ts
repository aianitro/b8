// AI1 — static pins on the category suggester's reads and on where its model id and its old
// transfer bias may live. W1, W3, W4, W6, W7, W8 of plan/tasks/AI1-suggest-precedents/SPEC.md.
//
// EVERY TEST HERE IS A PROXY. It reads source text, not behaviour: it says a statement is WRITTEN
// a certain way, not that it returns the right rows. The behaviour — no gift row, hidden row,
// untracked row or other person's proposal reaching the prompt — is proven against Postgres by the
// AI1-I tests in app/api/v1/categories/suggesterPrecedents.test.ts. These pins exist because they
// fail in milliseconds, with no database, at the exact line a later edit broke, and because some of
// what they pin (one model id, no app name in the reader) has no behaviour to test.
//
// SQL is found by walking the TypeScript AST for template literals, not by a regex over the file,
// so a comment that mentions `FROM transactions` or `SUGGESTER_ROWS` is not mistaken for a query.

import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const WEB = fileURLToPath(new URL('..', import.meta.url));
const rel = (f: string) => relative(WEB, f).split('\\').join('/');
const SUGGESTER = join(WEB, 'lib/categorySuggester.ts');
const EVAL = join(WEB, 'scripts/suggestEval.ts');
const source = readFileSync(SUGGESTER, 'utf8');

const sf = ts.createSourceFile(SUGGESTER, source, ts.ScriptTarget.Latest, true);

/** Every template literal in the file, as written (with `${…}` kept), and every call's callee text. */
const templates: string[] = [];
const callees: string[] = [];
(function walk(node: ts.Node) {
  if (ts.isTemplateExpression(node) || ts.isNoSubstitutionTemplateLiteral(node)) templates.push(node.getText(sf));
  if (ts.isCallExpression(node)) callees.push(node.expression.getText(sf));
  ts.forEachChild(node, walk);
})(sf);

const sql = templates.filter((t) => /\b(SELECT|UPDATE)\b/.test(t));
const throughRows = sql.filter((t) => t.includes('${SUGGESTER_ROWS}'));

/** Non-test source files under `dir`, recursively. */
function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const f = join(dir, e.name);
    if (e.isDirectory()) return e.name === 'node_modules' || e.name.startsWith('.') ? [] : sources(f);
    return /\.(ts|tsx|mts|mjs|js)$/.test(e.name) && !/\.test\.(ts|tsx|mts)$/.test(e.name) ? [f] : [];
  });
}

describe('AI1 suggester wiring (static proxies; behaviour in suggesterPrecedents.test.ts)', () => {
  it('AI1-W1 SUGGESTER_ROWS is visibleTransactions(null), and visibleTransactions is called nowhere else in the file', () => {
    expect(source).toMatch(/const SUGGESTER_ROWS = visibleTransactions\(null\);/);
    expect(callees.filter((c) => c === 'visibleTransactions')).toHaveLength(1);
    // The reads are there to be checked: unfiled, history, precedents, corrections.
    expect(throughRows.length).toBeGreaterThanOrEqual(4);
  });

  it('AI1-W3 every statement that reads SUGGESTER_ROWS also drops gift_masked rows', () => {
    for (const t of throughRows) expect({ t, drops: /\bNOT\s+t\.gift_masked\b/.test(t) }).toEqual({ t, drops: true });
  });

  it('AI1-W4 the corrections statement reads its subject through SUGGESTER_ROWS and keeps only this suggester\'s rejected categorize proposals by decision time', () => {
    // The unfiled read also mentions agent_proposals (no pending proposal); the corrections read is
    // the one through SUGGESTER_ROWS that selects REJECTED proposals.
    const corrections = throughRows.filter((t) => t.includes('agent_proposals') && t.includes("decision = 'rejected'"));
    expect(corrections).toHaveLength(1);
    for (const needle of ["decision = 'rejected'", 'proposed_by IS NULL', "kind = 'categorize_transaction'", 'decided_at'])
      expect({ needle, present: corrections[0].includes(needle) }).toEqual({ needle, present: true });
    // The subject is joined from the gift-safe relation, never from the table.
    expect(corrections[0]).not.toMatch(/\bJOIN\s+transactions\b/);
  });

  it('AI1-W6 every read through SUGGESTER_ROWS, the examples read included, has an ORDER BY', () => {
    const examples = throughRows.filter((t) => t.includes("INTERVAL '365 days'"));
    expect(examples).toHaveLength(1);
    for (const t of throughRows) expect({ t, ordered: /\bORDER BY\b/.test(t) }).toEqual({ t, ordered: true });
  });

  it('AI1-W7 the model id is written once, in a lib module that does not import the database, and the eval imports it', () => {
    const model = 'claude-haiku-4-5-20251001';
    const holders = [...sources(join(WEB, 'lib')), ...sources(join(WEB, 'scripts'))]
      .filter((f) => readFileSync(f, 'utf8').includes(model)).map(rel);
    expect(holders).toEqual(['lib/domain/categorySuggest.ts']);
    const holder = readFileSync(join(WEB, holders[0]), 'utf8');
    expect(holder).not.toMatch(/from\s+['"](\.\.?\/)*(lib\/)?db['"]/);
    expect(holder).not.toMatch(/from\s+['"]@\/lib\/db['"]|from\s+['"]pg['"]/);
    const evalSource = readFileSync(EVAL, 'utf8');
    expect(evalSource.includes(model)).toBe(false);
    expect(evalSource).toMatch(/SUGGEST_MODEL/);
  });

  it('AI1-W8 the reader names no payment app, and the old transfer bias lives only in the eval\'s frozen before-prompt', () => {
    for (const app of ['venmo', 'zelle', 'cash app', 'paypal'])
      expect({ app, inReader: source.toLowerCase().includes(app) }).toEqual({ app, inReader: false });
    // The legacy sentence was "Money moving between the owner's own accounts is a transfer if the
    // list has such a category." Its second half is unique to it and is pinned absent from every lib
    // file. Its first half is ordinary English — lib/domain/brokerageStatement.ts uses it to define a
    // transfer for its own purpose — so it is pinned absent only from the suggester's two files.
    const bias = ['is a transfer if the', 'moving between the owner'];
    for (const f of sources(join(WEB, 'lib'))) {
      const text = readFileSync(f, 'utf8');
      expect({ file: rel(f), present: text.includes(bias[0]) }).toEqual({ file: rel(f), present: false });
    }
    for (const f of [SUGGESTER, join(WEB, 'lib/domain/categorySuggest.ts')]) {
      const text = readFileSync(f, 'utf8');
      for (const b of bias) expect({ file: rel(f), b, present: text.includes(b) }).toEqual({ file: rel(f), b, present: false });
    }
    const evalSource = readFileSync(EVAL, 'utf8');
    for (const b of bias) expect({ b, inEval: evalSource.includes(b) }).toEqual({ b, inEval: true });
  });
});
