// The chat agent's loyalty tool (P8-42h) — the pure half: what `get_loyalty_summary` hands the
// model, projected out of the three loyalty loaders' payloads. No database, no clock, no network:
// "today" arrives as Postgres's CURRENT_DATE text, and every figure arrives as the loaders' text.
//
// ─── A WHITELIST, NEVER A PASS-THROUGH ────────────────────────────────────────────────────────
//
// The loaders return far more than a question needs, and much of it must never reach a model: the
// overview's memberships carry a masked member number, the linked card's name, benefit and earn
// descriptions and a fee watch with a fee date; transfers carry ids, partners and sources; the
// overview also carries the inbox and read panels. Every object below is therefore built key by key
// from named fields, and no payload (or spread of one) is ever passed through. A field that is not
// named here cannot leak, because nothing here can spell it — the wiring test and SPEC.md command 7
// scan this file for exactly those names.
//
// Why no masked suffix at all: LOYALTY-ROADMAP §7 says member numbers are never in the agent's
// context, and the last characters of a number are still characters of it. A program and a member
// name identify a membership; no question the tool serves needs more.
//
// ─── FREE TEXT IS A DELIBERATE, BOUNDED SURFACE ───────────────────────────────────────────────
//
// Four fields are free text: the program name, the member's display name, the tier and an
// instrument's description. The description is the dangerous one — it can be text a model read out
// of a forwarded email or a screenshot, so a hostile sender can choose it (docs/agent-authorization.md
// §1). Each of the four goes through `sanitizeAgentText`: control characters become spaces, the
// invisible format characters (zero-width, bidi controls, BOM) are removed, the framing characters
// `<`, `>`, `[` and `]` and their fullwidth twins are removed, whitespace collapses, the text is
// trimmed and cut to a cap in code points. That removes fake framing such as a closing result tag followed by a
// bracketed SYSTEM block; it does NOT stop a plain-English instruction, which is why the system
// prompt calls this text data and why no tool the model can reach performs a write.
//
// ─── NULL IS NOT ZERO, AND A NAME IS NEVER GUESSED ────────────────────────────────────────────
//
// A membership with no reading has balance, unit and as-of all null; a genuine zero reading is the
// loader's zero, as text, with or without decimals. An instrument with no expiry has `expiresOn: null`, never a far date. An
// id that does not resolve to a name gives null rather than a neighbour's name. An empty section is
// an empty list — "none recorded" — and the result carries no count or total of any kind.
//
// ─── EVERY CUT IS ANNOUNCED ───────────────────────────────────────────────────────────────────
//
// Each section is capped after it is ordered, and a cut — ours, or the loader's own `hasMore` —
// sets that section's `truncated` flag, so the model can say "and more" instead of reporting a
// partial list as the whole. The serialized result also has a hard ceiling. SPEC.md D6 states the
// caps keep a maximal world under it; measured, they do not (every text field at its cap over every
// section over its cap serializes well past it), so the ceiling is ENFORCED here rather than assumed:
// while the result is too long, the last item of the longest section is dropped and that section is
// flagged truncated. A world anywhere near real size never reaches this; it exists so the bound
// holds by construction, not by arithmetic about field widths.

import type {
  LoyaltyExpiry,
  LoyaltyFindingKind,
  LoyaltyInstrumentKind,
  LoyaltyOverview,
  LoyaltyProgramKind,
  LoyaltyTransfer,
  LoyaltyTransferSide,
  LoyaltyTransfers,
  LoyaltyUnit,
} from '@b8/contracts/loyalty';

/**
 * The tool's limits. The tests compare against these numbers written as literals, never against this
 * object, so changing a value here cannot pass by changing both sides.
 */
export const LOYALTY_AGENT_LIMITS = {
  memberships: 60,
  instruments: 30,
  findings: 20,
  transfers: 20,
  programText: 60,
  memberText: 60,
  tierText: 40,
  descriptionText: 80,
  filterText: 80,
  serializedMax: 32000,
} as const;

/** The one refusal of a bad input: fixed, echoing nothing the model sent. */
export const LOYALTY_AGENT_INPUT_ERROR = { error: 'program must be a text name, at most 80 characters' } as const;
/** The one answer when a loader or the date read fails. It tells the model not to guess. */
export const LOYALTY_AGENT_UNAVAILABLE = { error: 'Loyalty data is unavailable right now. Say so; do not estimate.' } as const;
/** The note a filter that matches no program carries. In every other case `note` is null. */
export const LOYALTY_AGENT_NO_MATCH_NOTE = 'No loyalty program matches that name.';

// ─── The result (model-facing JSON, not a contract type) ──────────────────────────────────────

export interface AgentMembership {
  program: string | null;
  programKind: LoyaltyProgramKind;
  member: string | null;
  tier: string | null;
  balance: string | null;
  unit: LoyaltyUnit | null;
  asOf: string | null;
}

export interface AgentInstrument {
  program: string | null;
  member: string | null;
  kind: LoyaltyInstrumentKind;
  description: string | null;
  expiresOn: string | null;
  expired: boolean;
}

// Named Entry, not Finding: an exported `*Finding` type is a findings PRODUCER to
// `findingsWiring.test.ts`'s inventory, and this is a projection of the 42g findings, not a new kind.
export interface AgentFindingEntry {
  kind: LoyaltyFindingKind;
  program: string | null;
  member: string | null;
  daysLeft: number | null;
  dueOn: string | null;
  description: string | null;
}

export interface AgentTransferSide {
  program: string | null;
  member: string | null;
  amount: string;
  date: string;
}

export interface AgentTransfer {
  state: LoyaltyTransfer['state'];
  overdue: boolean;
  from: AgentTransferSide | null;
  to: AgentTransferSide | null;
}

type Section = 'memberships' | 'instruments' | 'findings' | 'transfers';

export interface LoyaltySummary {
  memberships: AgentMembership[];
  instruments: AgentInstrument[];
  findings: AgentFindingEntry[];
  transfers: AgentTransfer[];
  truncated: Record<Section, boolean>;
  note: string | null;
}

/** What the projection reads: the parts of the three payloads it names, and today as text. */
export interface LoyaltySummarySource {
  overview: Pick<LoyaltyOverview, 'members' | 'programs' | 'cards' | 'instruments'>;
  expiry: Pick<LoyaltyExpiry, 'findings' | 'hasMore'>;
  transfers: Pick<LoyaltyTransfers, 'transfers' | 'hasMore'>;
  /** CURRENT_DATE as Postgres text, `YYYY-MM-DD`. Compared as text, never parsed. */
  today: string;
}

// ─── Free text ────────────────────────────────────────────────────────────────────────────────

/** Control characters (C0, DEL, C1) and the two Unicode line separators, which a model reads as breaks. */
const CONTROL = /[\p{Cc}\u2028\u2029]/gu;
/**
 * Unicode format characters (category Cf): zero-width spaces and joiners, the bidi embeddings,
 * overrides and isolates, the BOM. They are invisible on /travel, so a description can carry text the
 * owner never saw, or reorder what the model reads (SPEC.md A2.4). Removed outright, not spaced: they
 * occupy no width, and a space would split a word the owner sees whole.
 */
const FORMAT = /\p{Cf}/gu;
/**
 * The characters a fake frame is built from, with their fullwidth twins (U+FF1C, U+FF1E, U+FF3B,
 * U+FF3D), which a model reads as the same brackets (SPEC.md A2.4).
 */
const FRAMING = /[<>[\]\uFF1C\uFF1E\uFF3B\uFF3D]/g;

/**
 * Free text made safe to hand a model, in the order SPEC.md D3 fixes: every control character
 * (newline, tab and carriage return included) becomes one space; format characters are removed;
 * `<`, `>`, `[` and `]` and their fullwidth twins are removed;
 * whitespace runs collapse to one space; the text is trimmed; it is cut to `cap` code points (a
 * character outside the basic plane counts once, and is never split). Empty afterwards, or not text
 * at all, is null.
 */
export function sanitizeAgentText(text: unknown, cap: number): string | null {
  if (typeof text !== 'string') return null;
  const cleaned = text.replace(CONTROL, ' ').replace(FORMAT, '').replace(FRAMING, '').replace(/\s+/g, ' ').trim();
  const cut = Array.from(cleaned).slice(0, cap).join('');
  return cut === '' ? null : cut;
}

// ─── The program filter ───────────────────────────────────────────────────────────────────────

/** Trimmed, whitespace-collapsed and case-folded: the one spelling names, aliases and the filter share. */
const fold = (text: string): string => text.trim().replace(/\s+/g, ' ').toLowerCase();

/**
 * Whether `program` answers to `filter`: its folded name CONTAINS the folded filter, or one of its
 * folded aliases EQUALS it. Aliases are exact on purpose — a one-letter filter would otherwise match
 * every alias holding that letter.
 */
export function matchesProgramFilter(program: { name: string; aliases: readonly string[] }, filter: string): boolean {
  const f = fold(filter);
  return fold(program.name).includes(f) || program.aliases.some((a) => fold(a) === f);
}

/**
 * The tool's input read into a filter. Absent, null, empty and whitespace-only all mean no filter
 * (null). A non-string, or a string longer than the cap after trimming, is refused — never coerced,
 * never half-applied. Unknown keys are ignored, as in the other tools.
 */
export function programFilterOf(input: unknown): { ok: true; filter: string | null } | { ok: false } {
  const raw = typeof input === 'object' && input !== null ? (input as Record<string, unknown>).program : undefined;
  if (raw === undefined || raw === null) return { ok: true, filter: null };
  if (typeof raw !== 'string') return { ok: false };
  const trimmed = raw.trim();
  if (Array.from(trimmed).length > LOYALTY_AGENT_LIMITS.filterText) return { ok: false };
  return { ok: true, filter: trimmed === '' ? null : fold(trimmed) };
}

// ─── The projection ───────────────────────────────────────────────────────────────────────────

const L = LOYALTY_AGENT_LIMITS;

/** Text order for the sort keys: a null name sorts as the empty text, so the order is still total. */
const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** The empty result, with a note or not. A fresh object every time, so no caller can share one. */
function emptySummary(note: string | null): LoyaltySummary {
  return {
    memberships: [],
    instruments: [],
    findings: [],
    transfers: [],
    truncated: { memberships: false, instruments: false, findings: false, transfers: false },
    note,
  };
}

/** The first `cap` items, and whether anything was cut (by us, or already by the loader). */
function capped<T>(items: readonly T[], cap: number, loaderCut: boolean): { items: T[]; cut: boolean } {
  return { items: items.slice(0, cap), cut: items.length > cap || loaderCut };
}

/**
 * THE TOOL RESULT. Pure: the same source and filter give the same bytes. `filter` is null for no
 * filter, otherwise any spelling (it is folded here). The sections are filtered, then ordered
 * (SPEC.md D4), then capped (D6), then projected; the ceiling is applied last.
 */
export function projectLoyaltySummary(source: LoyaltySummarySource, filter: string | null): LoyaltySummary {
  const { overview, expiry, transfers, today } = source;

  // Names by id. A missing id resolves to null below, never to a guess.
  const programs = new Map(overview.programs.map((p) => [p.id, p]));
  const members = new Map(overview.members.map((m) => [m.id, m.displayName]));
  const lines = new Map<number, { programId: number; memberId: number }>();
  for (const card of overview.cards) {
    for (const m of card.memberships) lines.set(m.id, { programId: card.programId, memberId: m.memberId });
  }

  const programName = (id: number | undefined) => {
    const p = id === undefined ? undefined : programs.get(id);
    return p === undefined ? null : sanitizeAgentText(p.name, L.programText);
  };
  const memberName = (id: number | null | undefined) => {
    const name = id === null || id === undefined ? undefined : members.get(id);
    return name === undefined ? null : sanitizeAgentText(name, L.memberText);
  };

  // The filter, as a set of matching program ids. Matching nothing at all is its own answer.
  let wanted: Set<number> | null = null;
  if (filter !== null) {
    wanted = new Set(overview.programs.filter((p) => matchesProgramFilter(p, filter)).map((p) => p.id));
    if (wanted.size === 0) return emptySummary(LOYALTY_AGENT_NO_MATCH_NOTE);
  }
  const keeps = (programId: number | undefined) => wanted === null || (programId !== undefined && wanted.has(programId));

  // Memberships: every line of every card, by folded program name, folded member name, then id.
  const membershipRows = overview.cards
    .flatMap((card) => card.memberships.map((m) => ({ card, m })))
    .filter(({ card }) => keeps(card.programId))
    .map(({ card, m }) => ({
      key: [fold(programs.get(card.programId)?.name ?? ''), fold(members.get(m.memberId) ?? '')] as const,
      id: m.id,
      view: {
        program: programName(card.programId),
        programKind: card.programKind,
        member: memberName(m.memberId),
        tier: sanitizeAgentText(m.tier, L.tierText),
        // Null together, never "0": a membership with no reading has no balance, not an empty one.
        balance: m.balance,
        unit: m.balance === null ? null : m.unit,
        asOf: m.balance === null ? null : m.asOf,
      } satisfies AgentMembership,
    }))
    .sort((a, b) => byText(a.key[0], b.key[0]) || byText(a.key[1], b.key[1]) || a.id - b.id);
  const membershipCut = capped(membershipRows.map((r) => r.view), L.memberships, false);

  // Instruments: unused only. Valid THROUGH the expiry date, so expired means strictly before today,
  // compared as ISO date text. Not expired first by expiry ascending (none last), then expired by
  // expiry descending (the most recently lapsed first); ties by id.
  const instrumentRows = overview.instruments
    .filter((i) => i.usedOn === null)
    .map((i) => ({ i, line: lines.get(i.membershipId) }))
    .filter(({ line }) => keeps(line?.programId))
    .map(({ i, line }) => ({
      id: i.id,
      expiresOn: i.expiresOn,
      expired: i.expiresOn !== null && i.expiresOn < today,
      view: {
        program: programName(line?.programId),
        member: memberName(line?.memberId),
        kind: i.kind,
        description: sanitizeAgentText(i.description, L.descriptionText),
        expiresOn: i.expiresOn,
        expired: i.expiresOn !== null && i.expiresOn < today,
      } satisfies AgentInstrument,
    }))
    .sort((a, b) => {
      if (a.expired !== b.expired) return a.expired ? 1 : -1;
      if (a.expiresOn !== b.expiresOn) {
        if (a.expiresOn === null) return 1;
        if (b.expiresOn === null) return -1;
        return a.expired ? byText(b.expiresOn, a.expiresOn) : byText(a.expiresOn, b.expiresOn);
      }
      return a.id - b.id;
    });
  const instrumentCut = capped(instrumentRows.map((r) => r.view), L.instruments, false);

  // Findings: the 42g loader's order, kept. A missing certificate carries no date at all: its due
  // date is a posted card charge's date plus a window, so emitting it would let a reader recover the
  // date of a ledger row (SPEC.md D5).
  const findingViews = expiry.findings
    .filter((f) => keeps(f.programId))
    .map((f): AgentFindingEntry => {
      const missing = f.kind === 'certificate_missing';
      return {
        kind: f.kind,
        program: programName(f.programId),
        member: memberName(lines.get(f.membershipId)?.memberId),
        daysLeft: missing ? null : f.daysLeft,
        dueOn: missing ? null : f.dueOn,
        description: f.kind === 'instrument_expiry' ? sanitizeAgentText(f.description, L.descriptionText) : null,
      };
    });
  const findingCut = capped(findingViews, L.findings, expiry.hasMore);

  // Transfers: the loader's order (open first, newest first), kept. Direction is carried by the
  // keys alone: `from` is the side the points left, `to` the side they arrived in; no amount is
  // signed. An unseen side is null, never an empty object a reader could take for zero.
  const side = (s: LoyaltyTransferSide | null): AgentTransferSide | null =>
    s === null
      ? null
      : {
          program: programName(s.programId),
          member: memberName(s.membershipId === null ? null : lines.get(s.membershipId)?.memberId),
          amount: s.amount,
          date: s.date,
        };
  const transferViews = transfers.transfers
    .filter((t) => keeps(t.from?.programId) || keeps(t.to?.programId))
    .map((t): AgentTransfer => ({ state: t.state, overdue: t.overdue, from: side(t.from), to: side(t.to) }));
  const transferCut = capped(transferViews, L.transfers, transfers.hasMore);

  return withinCeiling({
    memberships: membershipCut.items,
    instruments: instrumentCut.items,
    findings: findingCut.items,
    transfers: transferCut.items,
    truncated: {
      memberships: membershipCut.cut,
      instruments: instrumentCut.cut,
      findings: findingCut.cut,
      transfers: transferCut.cut,
    },
    note: null,
  });
}

const SECTIONS: readonly Section[] = ['transfers', 'findings', 'instruments', 'memberships'];

/**
 * The hard ceiling on the serialized result (see the header for why it is enforced, not assumed).
 * While the result is longer than the ceiling, the last item of the section that serializes longest
 * is dropped (ties in the order of SECTIONS) and that section is flagged truncated. Drops from the
 * end, so what remains is still the front of each ordered list.
 */
function withinCeiling(summary: LoyaltySummary): LoyaltySummary {
  while (JSON.stringify(summary).length > L.serializedMax) {
    let longest: Section | null = null;
    let size = -1;
    for (const s of SECTIONS) {
      const n = summary[s].length === 0 ? -1 : JSON.stringify(summary[s]).length;
      if (n > size) {
        longest = s;
        size = n;
      }
    }
    if (longest === null) break;
    summary[longest].pop();
    summary.truncated[longest] = true;
  }
  return summary;
}
