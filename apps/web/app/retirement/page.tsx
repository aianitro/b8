export const dynamic = 'force-dynamic';

// Retirement (RT1) — /retirement: the household's linked investment accounts (any non-liability investment account, RT3
// D1, supersedes RT1 A0-1) projected forward by age at a steady yearly growth rate, from today to the first-withdrawal age
// (plan/tasks/RT1-retirement-projection, owner decisions D1-D4). Three headline figures (today, at the retirement age, the
// yearly spend), a chart of value by age with a "Retire" and a "Withdrawals" marker, and an Edit control. Until
// settings are saved the page is a short form instead.
//
// TODAY IS THE DATABASE'S. The age, and so every milestone, is computed from CURRENT_DATE read here, never from the JS
// clock, so the page cannot show a different age to a server in another time zone at midnight.
//
// THE STARTING VALUE IS A DERIVED READ: the sum of each linked account's latest reading through the shared reducer
// (lib/retirementStore.ts). Nothing on this page is stored, so it moves by itself when a balance changes.
//
// COMPOSED TO GROW. The projection is one section; a later step (contributions, other income) adds a section beside it
// rather than reshaping this one. No framework for that is built now.
//
// NUMERIC-ONLY: it reads accounts, their valuations and the two retirement tables, never a ledger row.
//
// RT2 DRAWDOWN (plan/tasks/RT2-retirement-drawdown): with a yearly spend saved, a fourth headline says how long the money
// lasts, a line states the spend in today's dollars and the inflation it rises with, and the footnote says withdrawals ARE
// included. With no spend (`view.drawdown === null`) every element below renders exactly as RT1's, including the
// three-column headline grid and the "no withdrawals" footnote.
//
// RT8 TWO POOLS (plan/tasks/RT8-retirement-withdrawal-order): the spend comes from the other investments until the
// first-withdrawal age and from the 401k first after it. When the other investments run out before that age, the "Lasts"
// card carries one small amber line naming the uncovered ages and the chart shades them; the footnote says the order.
//
// RT9 SOCIAL SECURITY (plan/tasks/RT9-retirement-ssa-benefits): a chosen benefit reduces each withdrawal from the claim age.
// The page itself only gains one clause in the drawdown footnote; the marker and the shorter gap arrive in the view.
//
// RT12 BALANCE AT N (plan/tasks/RT12-retirement-balance-at-age): the view always ends the headlines with "Balance at N", so
// a projection has four cards without a spend and five with one. The grid class is chosen from that count: five across at
// lg with a spend, four without, and two per row below lg in both, the fifth card alone on its last row. RT1's three-card
// row can no longer happen on a projection, so its class is gone.

import { loadRetirement, databaseToday } from '@/lib/retirementStore';
import { buildRetirementView } from '@/lib/retirementView';
import RetirementSettingsForm from '@/components/RetirementSettingsForm';
import RetirementEditButton from '@/components/RetirementEditButton';
import RetirementProjectionChart from '@/components/charts/RetirementProjectionChart';

export default async function RetirementPage() {
  const [data, today] = await Promise.all([loadRetirement(), databaseToday()]);
  const view = buildRetirementView({ settings: data.settings, readings: data.readings, today, accounts: data.accounts });

  return (
    <div className="p-4 sm:p-8 max-w-5xl mx-auto">
      <div className="mb-6 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-slate-900">Retirement</h1>
        </div>
        {data.settings !== null ? <RetirementEditButton settings={data.settings} accounts={data.accounts} /> : null}
      </div>

      {view.kind === 'empty' ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
          <h2 className="text-lg font-semibold text-slate-900">Set up the projection</h2>
          <p className="mt-1 mb-4 text-sm text-slate-500">
            Pick the investment accounts to project and when you were born. The projection grows today&apos;s balance at a
            steady yearly rate with no contributions. Add a yearly spend to see how long the money lasts after you retire.
          </p>
          <RetirementSettingsForm settings={null} accounts={data.accounts} />
        </section>
      ) : view.kind === 'invalid' ? (
        <p className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">{view.message}</p>
      ) : (
        <>
          <div className={view.headlines.length === 5 ? 'mb-6 grid grid-cols-2 gap-3 lg:grid-cols-5' : 'mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4'}>
            {view.headlines.map((h) => (
              <div key={h.title} className="rounded-2xl border border-slate-200 bg-white p-3 sm:p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">{h.title}</p>
                <p className="mt-1 break-words font-mono text-xl font-semibold sm:text-2xl text-slate-900">{h.value}</p>
                <p className="mt-1 text-xs text-slate-400">{h.sub}</p>
                {h.note ? <p data-note="uncovered" className="mt-1 break-words text-xs text-amber-700">{h.note}</p> : null}
              </div>
            ))}
          </div>

          {view.notices.length > 0 ? (
            <div className="mb-6 grid gap-1 rounded-2xl border border-amber-200 bg-amber-50 p-4">
              {view.notices.map((n) => <p key={n} className="text-sm text-amber-800">{n}</p>)}
            </div>
          ) : null}

          {view.points.length > 0 ? (
            <section className="mb-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
              <RetirementProjectionChart points={view.points} split={view.split} gap={view.gap} markers={view.markers} domain={view.domain} />
            </section>
          ) : null}

          {view.drawdown === null ? (
            <p className="text-xs text-slate-400">
              Projected value, not adjusted for inflation. Growth only: no contributions and no withdrawals are included, and
              the rate is a steady average, not a forecast.
            </p>
          ) : (
            <p data-note="drawdown" className="text-xs text-slate-400">
              Projected value in future dollars. The yearly spend, in today&apos;s dollars and rising with inflation, is withdrawn
              monthly from the retirement age: from other investments until the first-withdrawal age, then from the 401k first
              and from other investments once the 401k is empty. A Social Security benefit, when one is chosen, reduces the
              withdrawal from the claim age; no contributions are included, and the rate is a steady average, not a forecast.
            </p>
          )}
        </>
      )}
    </div>
  );
}
