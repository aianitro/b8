// UX1 — the Categories page for the phone, by static render of the real manager (no browser and no
// jsdom here; what the page does in a real browser at 390 and 1470 px is the run in
// plan/tasks/UX1-categories-pwa/EVIDENCE.md).
//
//   U1: the add form is closed on arrival, behind an Add button in the app's style on the tab row.
//   U2: every category renders on both layouts; the phone list has no min-width or hidden ancestor;
//       each phone row's dialog is closed and holds the row's controls.
//   U3: the six request bodies, and that every write goes through them.
//   U4 (UX1a): every field the page can show on a phone is 16 px there, so iOS Safari does not zoom
//       the page in on focus and leave it zoomed with a sideways scroll.
//
// EVERYTHING IS FABRICATED: `UX1` names, round small budgets, ids made up here.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { BudgetCategory } from '@b8/contracts/types';
import CategoryManager, { ADD_STYLE } from '@/components/CategoryManager';
import CategoryAddForm from '@/components/CategoryAddForm';
import { categoryBody, CATEGORIES_PATH } from '@/components/categoryRequests';
import { phoneLineTwo } from '@/components/CategoryPhoneRow';
import { BudgetCell, type RowProps } from '@/components/CategoryControls';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {} }) }));

const WEB = fileURLToPath(new URL('../', import.meta.url));
const read = (f: string) => readFileSync(`${WEB}${f}`, 'utf8');
const textOf = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

const category = (id: number, name: string, over: Partial<BudgetCategory> = {}): BudgetCategory => ({
  id, name, annual_budget: 1200, landscape: 'operational', exclude_from_budget: false, is_income: false,
  control_mode: 'fixed', dedicated_account_id: null, monthly_amounts: null, created_at: '2026-01-01',
  ...over,
} as BudgetCategory);

const CATEGORIES = [
  category(1, 'UX1 Groceries', { control_mode: 'discretionary', dedicated_account_id: 'ux1-checking' }),
  category(2, 'UX1 Rent', { monthly_amounts: [100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100] }),
  category(3, 'UX1 Salary', { is_income: true, annual_budget: 2400 }),
  category(4, 'UX1 Roof Fund', { landscape: 'capital' }),
  category(5, 'UX1 Transfers', { exclude_from_budget: true, annual_budget: 0 }),
];
const ACCOUNTS = [
  { id: 'ux1-checking', name: 'UX1 Checking', landscape: 'operational' },
  { id: 'ux1-broker', name: 'UX1 Broker', landscape: 'capital' },
];
// The operational tab (the server's default) shows every operational category and the excluded one.
const VISIBLE = [1, 2, 3, 5];

const page = () => renderToStaticMarkup(createElement(CategoryManager, { categories: CATEGORIES, accounts: ACCOUNTS }));

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
/** The open tags enclosing the first tag that matches `marker`, outermost first. */
function ancestorsOf(html: string, marker: string): string[] {
  const stack: string[] = [];
  for (const m of html.matchAll(/<(\/?)([a-zA-Z][a-zA-Z0-9-]*)([^>]*)>/g)) {
    const [whole, closing, name] = m;
    if (closing) { stack.pop(); continue; }
    if (whole.includes(marker)) return [...stack];
    if (!VOID.has(name.toLowerCase()) && !whole.endsWith('/>')) stack.push(whole);
  }
  throw new Error(`no tag with ${marker}`);
}
/** The markup of the element whose open tag holds `marker`, through its matching close tag. */
function elementOf(html: string, marker: string): string {
  const start = html.indexOf(marker);
  const open = html.lastIndexOf('<', start);
  const name = /^<([a-zA-Z0-9-]+)/.exec(html.slice(open))![1];
  let depth = 0;
  const re = new RegExp(`<(/?)${name}\\b[^>]*>`, 'g');
  re.lastIndex = open;
  for (let m = re.exec(html); m; m = re.exec(html)) {
    depth += m[1] ? -1 : 1;
    if (depth === 0) return html.slice(open, m.index + m[0].length);
  }
  throw new Error(`unclosed ${name}`);
}

describe('Categories page on a phone (UX1)', () => {
  it('UX1-U1: the add form is closed on arrival, behind an Add button in the app style at the end of the tab row', () => {
    const html = page();
    // No form and no add panel in the first render; the form's own words are nowhere.
    expect(html).not.toContain('<form');
    expect(html).not.toContain('data-add-panel');
    for (const gone of ['Add Operational Category', 'e.g. Travel', 'Annual budget ($)', 'Dedicated Account']) expect(html, gone).not.toContain(gone);
    // The button: the app style verbatim (AddAccountForm), lucide Plus at 14, the word Add, collapsed.
    const tabs = elementOf(html, 'data-header="category-tabs"');
    const add = /<button type="button" aria-expanded="false" title="Add category" class="([^"]*)">([\s\S]*?)<\/button>/.exec(tabs);
    expect(add, 'the Add button is in the tab row').not.toBeNull();
    expect(add![1].startsWith(ADD_STYLE)).toBe(true);
    expect(add![2]).toMatch(/<svg[^>]*width="14" height="14"[^>]*class="lucide lucide-plus"/);
    expect(textOf(add![2])).toBe('Add');
    expect(read('components/AddAccountForm.tsx')).toContain(`className="${ADD_STYLE}"`);
    // At the right end: after both tabs, in a justify-between row.
    expect(tabs.indexOf('aria-expanded')).toBeGreaterThan(tabs.indexOf('>capital</button>'));
    expect(/^<div data-header="category-tabs" class="([^"]*)"/.exec(tabs)![1].split(' ')).toEqual(expect.arrayContaining(['flex', 'justify-between']));
    // Closed by state, opened only by the button, closed by Cancel/X or a successful add.
    const manager = read('components/CategoryManager.tsx');
    expect(manager).toContain('const [adding, setAdding] = useState(false);');
    expect(manager).toMatch(/\{adding && \(\s*<CategoryAddForm key=\{tab\} landscape=\{tab\}/);
    expect(manager).toContain('onClose={() => setAdding(false)} onAdded={() => { setAdding(false); router.refresh(); }}');

    // The form itself, rendered open: the same fields as before, plus Cancel.
    const form = renderToStaticMarkup(createElement(CategoryAddForm, { landscape: 'operational', accounts: ACCOUNTS.slice(0, 1), onClose: () => {}, onAdded: () => {} }));
    for (const s of ['Add Operational Category', '>Name<', 'Annual budget ($)', '>Allocation<', '>Outcome<', '>Income<', '>Control<', 'Dedicated Account', 'UX1 Checking', '>Add</button>', '>Cancel</button>', 'aria-label="Close"']) {
      expect(form, s).toContain(s);
    }
    const capital = renderToStaticMarkup(createElement(CategoryAddForm, { landscape: 'capital', accounts: [], onClose: () => {}, onAdded: () => {} }));
    expect(capital).toContain('Add Capital Category');
    expect(capital).not.toContain('>Control<');
    expect(capital).not.toContain('Dedicated Account');
  });

  it('UX1-U2: every row on both layouts; the phone list has no min-width or hidden ancestor; each phone dialog is closed and holds the row controls', () => {
    const html = page();
    const ids = (attr: string) => [...html.matchAll(new RegExp(`${attr}="(\\d+)"`, 'g'))].map((m) => Number(m[1])).sort();
    expect(ids('data-category-desktop')).toEqual(VISIBLE);
    expect(ids('data-category-phone')).toEqual(VISIBLE);
    expect(html).not.toContain('UX1 Roof Fund'); // the capital tab's
    // Desktop: the table keeps its min width, inside a wrapper hidden below sm.
    for (const label of ['Income', 'Outcome']) expect(html).toContain(`>${label}</h2>`);
    expect(html.match(/<div data-layout="desktop" class="hidden sm:block [^"]*"><table class="w-full min-w-\[48rem\] text-sm">/g)).toHaveLength(2);
    // Phone: no ancestor carries the min width or hides it, and it is itself hidden from sm up only.
    expect(html.match(/<ul data-layout="phone" class="sm:hidden [^"]*"/g)).toHaveLength(2);
    for (const marker of ['data-layout="phone"', 'data-category-phone="1"']) {
      for (const a of ancestorsOf(html, marker)) {
        expect(a, marker).not.toContain('min-w-');
        expect(a, marker).not.toMatch(/class="([^"]* )?hidden[ "]/);
        expect(a, marker).not.toMatch(/<table|<td|<tr/);
      }
    }
    // The two lines of a phone row.
    const phone = (id: number) => elementOf(html, `data-category-phone="${id}"`);
    expect(textOf(phone(1))).toMatch(/^UX1 Groceries \$1,200 Discretionary · UX1 Checking · \$100\/mo/);
    expect(textOf(phone(2))).toMatch(/^UX1 Rent \$1,200 Fixed · \$100\/mo/);
    expect(textOf(phone(3))).toMatch(/^UX1 Salary \$2,400 \$200\/mo/);
    expect(textOf(phone(5))).toBe('UX1 Transfers — Excluded from the budget');
    expect(phoneLineTwo(CATEGORIES[3], ACCOUNTS)).toEqual(['$100/mo']); // capital: control is inert
    // Each editable row: a button opening one closed dialog holding every control of the table row.
    for (const id of [1, 2, 3]) {
      const row = phone(id);
      expect(row, String(id)).toMatch(/^<li data-category-phone="\d+"><button type="button" aria-haspopup="dialog"/);
      const dialogs = [...row.matchAll(/<dialog([^>]*)>([\s\S]*?)<\/dialog>/g)];
      expect(dialogs, String(id)).toHaveLength(1);
      expect(dialogs[0][1]).not.toMatch(/\bopen\b/);
      const d = dialogs[0][2];
      const field = (f: string) => (d.match(new RegExp(`data-field="${f}"`, 'g')) ?? []).length;
      for (const f of ['control', 'account', 'annual', 'schedule', 'income', 'remove']) expect(field(f), `${f} in ${id}`).toBe(1);
      // The control mode select only where it is live (an outgoing operational row), as in the table.
      expect(d.includes('>Discretionary</option>'), String(id)).toBe(id !== 3);
      expect(d, String(id)).toMatch(/<option value=""[^>]*>— none —<\/option>/);
      expect(d, String(id)).toContain(id === 2 ? 'title="Derived from the custom schedule' : `data-annual-edit="${id}"`);
      expect(d, String(id)).toContain(id === 2 ? '>$100/mo</button>' : '>Every month</button>');
      expect(d, String(id)).toContain(id === 3 ? '→ outcome' : '→ income');
      expect(d, String(id)).toContain('>Remove</button>');
      expect(d, String(id)).toContain('aria-label="Close"');
      expect(d, String(id)).toContain(`href="/categories/${encodeURIComponent(CATEGORIES[id - 1].name)}"`);
    }
    // The excluded row has no controls, as in the table.
    expect(phone(5)).not.toContain('<dialog');
    expect(phone(5)).not.toContain('<button');
    // The desktop row still has its inline controls (unchanged).
    const desk = elementOf(html, 'data-category-desktop="1"');
    for (const s of ['>Discretionary</option>', '— none —', 'data-annual-edit="1"', '>Every month</button>', '→ income', '>Remove</button>']) expect(desk, s).toContain(s);
  });

  it('UX1-U3: the request bodies are unchanged and every write goes through them', () => {
    expect(CATEGORIES_PATH).toBe('/api/v1/categories');
    expect(categoryBody.add({ name: '  UX1 Travel ', annualBudget: 600, landscape: 'operational', isIncome: false, controlMode: 'discretionary', dedicatedAccountId: '', monthlyAmounts: null }))
      .toEqual({ name: 'UX1 Travel', annual_budget: 600, landscape: 'operational', is_income: false, control_mode: 'discretionary', dedicated_account_id: null, monthly_amounts: null });
    expect(Object.keys(categoryBody.add({ name: 'a', annualBudget: 1, landscape: 'capital', isIncome: true, controlMode: 'fixed', dedicatedAccountId: 'ux1-broker', monthlyAmounts: [1] })))
      .toEqual(['name', 'annual_budget', 'landscape', 'is_income', 'control_mode', 'dedicated_account_id', 'monthly_amounts']);
    expect(categoryBody.add({ name: 'a', annualBudget: 1, landscape: 'capital', isIncome: true, controlMode: 'fixed', dedicatedAccountId: 'ux1-broker', monthlyAmounts: [1] }).dedicated_account_id).toBe('ux1-broker');
    expect(categoryBody.remove(7)).toEqual({ id: 7 });
    expect(categoryBody.toggleIncome(7, false)).toEqual({ id: 7, is_income: true });
    expect(categoryBody.toggleIncome(7, true)).toEqual({ id: 7, is_income: false });
    expect(categoryBody.annualBudget(7, 300)).toEqual({ id: 7, annual_budget: 300 });
    expect(categoryBody.controlMode(7, 'fixed')).toEqual({ id: 7, control_mode: 'fixed' });
    expect(categoryBody.dedicatedAccount(7, null)).toEqual({ id: 7, dedicated_account_id: null });
    expect(categoryBody.monthlyAmounts(7, null)).toEqual({ id: 7, monthly_amounts: null });
    // The one fetch is the helper's; each write names its method and its body.
    const requests = read('components/categoryRequests.ts');
    expect(requests).toContain("headers: { 'Content-Type': 'application/json' },\n    body: JSON.stringify(body),");
    const manager = read('components/CategoryManager.tsx');
    const form = read('components/CategoryAddForm.tsx');
    for (const f of ['CategoryManager', 'CategoryAddForm', 'CategoryTable', 'CategoryPhoneRow', 'CategoryControls']) expect(read(`components/${f}.tsx`), f).not.toContain('fetch(');
    expect(form).toContain("categoryRequest('POST', categoryBody.add({ name, annualBudget, landscape, isIncome, controlMode, dedicatedAccountId, monthlyAmounts }))");
    for (const s of [
      "categoryRequest('PATCH', categoryBody.annualBudget(id, amount))",
      "categoryRequest('PATCH', categoryBody.controlMode(id, mode))",
      "writeThenRefresh('PATCH', categoryBody.toggleIncome(id, current))",
      "writeThenRefresh('DELETE', categoryBody.remove(id))",
      "writeThenRefresh('PATCH', categoryBody.monthlyAmounts(id, amounts))",
      "writeThenRefresh('PATCH', categoryBody.dedicatedAccount(id, accountId))",
    ]) expect(manager, s).toContain(s);
  });

  it('UX1a-U4: every input, select and textarea the page can show is 16 px below sm, in the source and in the markup', () => {
    // A field's class is phone-safe when it carries `text-base` (or `text-[16px]`) and every smaller
    // size in it is behind a breakpoint (`sm:text-sm`, `sm:text-xs`), never bare.
    const SMALL = /(^|\s)text-(xs|sm|\[1[0-5]px\])(?=\s|$)/;
    const phoneSafe = (cls: string) => /(^|\s)text-(base|\[16px\])(\s|$)/.test(cls) && !SMALL.test(cls);

    // 1. Source scan: every <input, <select and <textarea in the page's components, with a className
    //    built from string constants resolved in place.
    const FILES = ['CategoryManager', 'CategoryAddForm', 'CategoryControls', 'CategoryPhoneRow', 'CategoryTable', 'MonthlyAmountsEditor'];
    let fields = 0;
    for (const f of FILES) {
      const src = read(`components/${f}.tsx`);
      const consts = new Map([...src.matchAll(/^const ([A-Z_]+) = '([^']*)';/gm)].map((m) => [m[1], m[2]]));
      for (const m of src.matchAll(/<(input|select|textarea)\b/g)) {
        const lineStart = src.lastIndexOf('\n', m.index!) + 1;
        if (/^\s*(\/\/|\*|\/\*)/.test(src.slice(lineStart, m.index!)) || src.slice(lineStart, m.index!).includes('//')) continue; // a comment
        // The opening tag: up to the first `>` or `/>` outside braces and strings.
        let i = m.index! + 1, depth = 0, quote: string | null = null;
        for (; i < src.length; i++) {
          const ch = src[i];
          if (quote) { if (ch === quote) quote = null; continue; }
          if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
          if (ch === '{') depth++;
          else if (ch === '}') depth--;
          else if (ch === '>' && depth === 0) break;
        }
        const tag = src.slice(m.index!, i + 1);
        const cls = /className=(?:"([^"]*)"|\{`([\s\S]*?)`\}|\{([A-Z_]+)\})/.exec(tag);
        expect(cls, `${f}: a ${m[1]} without a className`).not.toBeNull();
        const text = (cls![1] ?? cls![2] ?? `\${${cls![3]}}`).replace(/\$\{([A-Z_]+)\}/g, (_, k) => consts.get(k) ?? '');
        // Template branches (`a ? 'x' : 'y'`): each quoted alternative must be safe with the fixed part.
        const fixed = text.replace(/\$\{[^}]*\}/g, ' ');
        const branches = [...text.matchAll(/\$\{[^}]*\}/g)].flatMap((b) => [...b[0].matchAll(/'([^']*)'/g)].map((q) => q[1]))
          .filter((b) => /text-/.test(b));
        const variants = branches.length ? branches.map((b) => `${fixed} ${b}`) : [fixed];
        for (const v of variants) expect(phoneSafe(v), `${f}: ${m[1]} class "${v.replace(/\s+/g, ' ').trim()}"`).toBe(true);
        fields++;
      }
    }
    // The add form's four fields, the two row selects, the annual input and the month fields.
    expect(fields).toBe(8);

    // 2. The markup: every field the page, the open add form and an annual edit in progress render.
    const editing = (id: number): RowProps => ({
      accounts: ACCOUNTS, editingBudgetId: id, editingBudgetValue: '1200', budgetError: null, controlModeErrorId: null, controlModeError: null,
      onEditingBudgetValueChange: () => {}, onSaveBudget: () => {}, onCancelEditBudget: () => {}, onStartEditBudget: () => {}, onToggleIncome: () => {},
      onDelete: () => {}, onSaveMonthlyAmounts: async () => {}, onSetDedicatedAccount: () => {}, onSaveControlMode: () => {},
    });
    const html = [
      page(),
      renderToStaticMarkup(createElement(CategoryAddForm, { landscape: 'operational', accounts: ACCOUNTS.slice(0, 1), onClose: () => {}, onAdded: () => {} })),
      renderToStaticMarkup(createElement(BudgetCell, { c: CATEGORIES[0], row: editing(1) })),
    ].join('');
    const tags = [...html.matchAll(/<(input|select|textarea)\b[^>]*class="([^"]*)"/g)];
    expect(tags.length).toBeGreaterThan(10);
    for (const t of tags) expect(phoneSafe(t[2]), `${t[1]} class "${t[2]}"`).toBe(true);
    expect(html.match(/<(input|select|textarea)\b/g)).toHaveLength(tags.length); // none without a class
  });
});
