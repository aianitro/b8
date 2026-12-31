'use client';

// Retirement projection (RT1) — value by age, from today to the first-withdrawal age. The points, the markers and the axis
// domain arrive ready from the server (`buildRetirementView` in lib/retirementView.ts); this component only draws them, and
// fetches nothing.
//
// THE X AXIS IS AGE, AS A NUMBER. Today is usually a fractional age (59 years 6 months is 59.5), so a category axis would
// space today's point a whole step from the next birthday and could not place a marker between two points. A numeric axis
// over [today, withdrawal age] puts every point and both markers where they belong; the ticks are the whole ages. The year
// of each age is in the tooltip.
//
// Retirement money is capital, so the series is the capital violet. The two markers are neutral slate: they are dates,
// not a judgement. Today's point is drawn as a dot of its own so "where you are now" reads at a glance. "Retire" sits above
// the plot and "Withdrawals" inside its bottom edge: five years apart is under a hundred pixels on a phone, and two
// labels at the same height overlapped there.
//
// RT2: with a yearly spend the axis runs to the depletion instant (or age 100) and a third marker, "Runs out", stands at
// the depletion instant. That instant is the axis's right end, so its label sits inside the plot to the left of the line,
// near the top: a centred label there would be clipped by the right margin, and the top-inside position keeps it off both
// "Retire" (above the plot) and "Withdrawals" (bottom edge). The value axis starts at 0 explicitly: a drawdown ends
// at exactly 0 and is never drawn below it.
//
// 401k SPLIT (owner 2026-12-30): with both a 401k and another investment account holding a balance, the area is two stacked
// bands, 401k in the capital violet at the bottom and other investments in teal on top, with a legend under the plot and
// both amounts plus the total in the tooltip. RT8 supersedes RT5 proportional bands: each band is that pool's own projected
// balance, read from the point (`k401`, `other`), where the other band is the total minus the 401k band, so the top edge is
// exactly the total line to the cent.
//
// RT8 UNCOVERED STRETCH: when the other investments run out before the withdrawal age and the 401k is kept closed until
// then, an amber band (uiux-promax: amber is the warning colour, kept apart from the capital violet and the teal of the
// bands) covers those ages, labelled "Uncovered" inside its top-left corner. The top-left keeps the label off "Retire"
// (above the plot), "Withdrawals" (bottom edge of its line, the band's right end) and "Runs out" (top right of the plot).
// It is drawn at low opacity before the series, so the bands stay readable through it. The label is left off a band narrower
// than 8% of the axis (`gap.label`, decided in the view, GATES A2-2): there it would spill out of the band onto "Runs out".
//
// RT9 "Claims SSA": a fourth marker at the Social Security claim age, drawn exactly like the others (dashed slate, 12 px
// label) and only when the view put it in the list. On a vertical ReferenceLine Recharts anchors an `insideBottomRight`
// label at its END, so "Withdrawals" reads to the LEFT of its line on the bottom row, and an `insideBottomLeft` label at
// its START, so it reads to the RIGHT of its own line. "Runs out" (`insideTopRight`) reads to the left of its line on the
// top row, and "Retire" sits above the plot. A "Claims SSA" label at the bottom-left alone would therefore run rightwards
// into "Withdrawals" whenever the claim age is a few years before the withdrawal age (G3 B1: claim 62 against withdrawal
// 63 or 65 overlapped at 390 px). So it is lifted onto a row of its own, `CLAIMS_ROW_DY` above the bottom row: a 12 px
// label's box is 16 px tall in the browser, so 20 px clears "Withdrawals" with a gap, and the plot is far taller than two
// rows, so it never reaches "Runs out" or the gap band's "Uncovered" on the top row. No other label moves, and which
// markers render, and in what order, is the view's and unchanged.
// SSA LINE (owner 2026-12-31): the yearly Social Security benefit (`ssa` on each point, from the claim month, inflated
// like the spend) is a line on its own right-hand axis: a few tens of thousands a year beside a balance in the millions
// would lie flat on the left axis. It is dark slate and dashed (owner 2026-12-31: the first blue-500 line was not seen at
// all, since it sat on the violet 401k edge and vanished into the teal band), so it reads as a third line OVER both bands
// rather than as one more band edge; the slate-800 is the app's "line over the chart" colour (CASHFLOW_HEX.net). The right
// axis has five even ticks from 0 to its rounded top, so its labels never crowd. The legend names it and the tooltip gives
// the yearly and monthly amounts. With no benefit in force no point carries `ssa`, and neither the axis nor the line is
// drawn.
// "Claims SSA" and "Runs out" are drawn from one small list, each with its own fixed position, row and label, so the
// source keeps the three ReferenceLine elements RT1-U1 pins (that test, frozen since RT2, counts the elements written in
// this file).

import { Area, CartesianGrid, ComposedChart, Line, ReferenceArea, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CASHFLOW_HEX, LANDSCAPE_HEX } from '@/lib/chartColors';
import type { RetirementChartGap, RetirementChartMarker, RetirementChartPoint, RetirementChartSplit } from '@/lib/retirementView';

const fmt = (v: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(v);

/** Short y-axis money: thousands as "k", millions as "M" with one decimal. */
const axisMoney = (v: number) => (Math.abs(v) >= 1_000_000 ? `$${(v / 1_000_000).toFixed(1)}M` : `$${(v / 1000).toFixed(0)}k`);

const MARKER = '#94a3b8'; // slate-400
/** RT9: how far above the bottom row the "Claims SSA" label sits, in px (negative is up), so it never shares a row. */
const CLAIMS_ROW_DY = -20;
/**
 * The right axis tops out at this multiple of the largest benefit, so the line runs through the middle of the plot and
 * stays clear of the top row of labels ("Runs out", "Uncovered"); at 'auto' it hugged the top edge through "Runs out".
 */
const SSA_HEADROOM = 1.6;
/**
 * A white outline under every marker label (stroke painted first), so the dashed SSA line, which starts at the claim age,
 * never runs through the "Claims SSA" text. Set in CSS on a wrapper so each ReferenceLine's label props stay as they are.
 */
const LABEL_HALO =
  '[&_.recharts-label]:[stroke:#fff] [&_.recharts-label]:[stroke-width:3px] [&_.recharts-label]:[paint-order:stroke]';
/** Rounds an axis top up to 1, 2 or 5 times a power of ten, so the right axis's ticks are round figures. */
const niceCeil = (v: number) => {
  if (!(v > 0)) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  return ([1, 2, 5, 10].find((m) => m * p >= v) ?? 10) * p;
};
const SSA = CASHFLOW_HEX.net; // slate-800: the SSA benefit line, dashed, on the right axis
const OTHER = '#14b8a6'; // teal-500: other investments, beside the 401k's capital violet
const UNCOVERED = '#d97706'; // amber-600: the uiux-promax warning token
const UNCOVERED_TEXT = '#b45309'; // amber-700, for the label's contrast on white

const TIP_STYLE = { border: '1px solid #e2e8f0', borderRadius: '10px', fontSize: 12, boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.05)' };

export default function RetirementProjectionChart({
  points,
  split = null,
  gap = null,
  markers,
  domain,
}: {
  points: RetirementChartPoint[];
  split?: RetirementChartSplit | null;
  gap?: RetirementChartGap | null;
  markers: RetirementChartMarker[];
  domain: [number, number];
}) {
  if (points.length === 0) return null;
  const today = points.find((p) => p.today);
  const ticks: number[] = [];
  for (let a = Math.ceil(domain[0]); a <= domain[1]; a++) ticks.push(a);
  const retire = markers.find((m) => m.label === 'Retire');
  const withdraw = markers.find((m) => m.label === 'Withdrawals');
  const runsOut = markers.find((m) => m.label === 'Runs out');
  const claims = markers.find((m) => m.label === 'Claims SSA');
  const insideMarkers = [
    claims && { age: claims.age, value: 'Claims SSA', position: 'insideBottomLeft' as const, dy: CLAIMS_ROW_DY },
    runsOut && { age: runsOut.age, value: 'Runs out', position: 'insideTopRight' as const, dy: 0 },
  ].filter((m) => m !== undefined);
  const hasSsa = points.some((p) => p.ssa !== undefined);
  const ssaTop = niceCeil(Math.max(0, ...points.map((p) => p.ssa ?? 0)) * SSA_HEADROOM);
  const ssaTicks = [0, 1, 2, 3, 4, 5].map((i) => (ssaTop * i) / 5);
  const labelOf = (age: unknown) => points.find((p) => p.age === Number(age))?.label ?? `Age ${String(age)}`;

  return (
    <div className={LABEL_HALO}>
    <ResponsiveContainer width="100%" height={260}>
      <ComposedChart data={points} margin={{ top: 24, right: hasSsa ? 0 : 16, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
        <XAxis
          dataKey="age" type="number" domain={domain} ticks={ticks} allowDecimals={false}
          tick={{ fontSize: 12, fill: '#94a3b8' }} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={8}
        />
        <YAxis domain={[0, 'auto']} tick={{ fontSize: 12, fill: '#94a3b8' }} tickFormatter={axisMoney} axisLine={false} tickLine={false} width={56} />
        {hasSsa && (
          <YAxis yAxisId="ssa" orientation="right" domain={[0, ssaTop]} ticks={ssaTicks} interval={0} tick={{ fontSize: 12, fill: SSA }} tickFormatter={axisMoney} axisLine={false} tickLine={false} width={48} />
        )}
        {split === null && !hasSsa ? (
          <Tooltip
            formatter={(v) => [fmt(Number(v)), 'Projected']}
            labelFormatter={labelOf}
            contentStyle={TIP_STYLE}
          />
        ) : (
        <Tooltip
          content={({ active, payload, label }) => {
            const p = active ? (payload?.[0]?.payload as RetirementChartPoint | undefined) : undefined;
            if (!p) return null;
            return (
              <div style={TIP_STYLE} className="bg-white px-3 py-2">
                <p className="mb-1 text-slate-500">{labelOf(label)}</p>
                {split === null ? null : (
                  <>
                    <p style={{ color: OTHER }}>Other investments: {fmt(p.other ?? 0)}</p>
                    <p style={{ color: LANDSCAPE_HEX.capital }}>401k: {fmt(p.k401 ?? 0)}</p>
                  </>
                )}
                <p className={split === null ? 'font-semibold text-slate-900' : 'mt-1 font-semibold text-slate-900'}>
                  {split === null ? 'Projected' : 'Total'}: {fmt(p.value)}
                </p>
                {p.ssa === undefined ? null : (
                  <p className="mt-1" style={{ color: SSA }}>SSA benefit: {fmt(p.ssa)} a year ({fmt(p.ssa / 12)} a month)</p>
                )}
              </div>
            );
          }}
        />
        )}
        {gap && (
          <ReferenceArea
            x1={gap.from} x2={gap.to} fill={UNCOVERED} fillOpacity={0.12} stroke="none" ifOverflow="hidden"
            label={gap.label ? { value: 'Uncovered', position: 'insideTopLeft', fontSize: 12, fill: UNCOVERED_TEXT } : undefined}
          />
        )}
        {split === null ? (
          <Area
            dataKey="value" type="monotone" stroke={LANDSCAPE_HEX.capital} strokeWidth={2.5}
            fill={LANDSCAPE_HEX.capital} fillOpacity={0.1} dot={points.length === 1 ? { r: 4 } : false} isAnimationActive={false}
          />
        ) : (
          [
            <Area
              key="k401" dataKey="k401" stackId="split" type="monotone" stroke={LANDSCAPE_HEX.capital} strokeWidth={2}
              fill={LANDSCAPE_HEX.capital} fillOpacity={0.25} dot={points.length === 1 ? { r: 4 } : false} isAnimationActive={false}
            />,
            <Area
              key="other" dataKey="other" stackId="split" type="monotone" stroke={OTHER} strokeWidth={2}
              fill={OTHER} fillOpacity={0.2} dot={points.length === 1 ? { r: 4 } : false} isAnimationActive={false}
            />,
          ]
        )}
        {hasSsa && (
          <Line yAxisId="ssa" dataKey="ssa" type="linear" stroke={SSA} strokeWidth={2.5} strokeDasharray="6 4" dot={false} connectNulls={false} isAnimationActive={false} />
        )}
        {retire && (
          <ReferenceLine x={retire.age} stroke={MARKER} strokeDasharray="4 3" label={{ value: 'Retire', position: 'top', fontSize: 12, fill: '#64748b' }} />
        )}
        {withdraw && (
          <ReferenceLine x={withdraw.age} stroke={MARKER} strokeDasharray="4 3" label={{ value: 'Withdrawals', position: 'insideBottomRight', fontSize: 12, fill: '#64748b' }} />
        )}
        {insideMarkers.map((m) => (
          <ReferenceLine key={m.value} x={m.age} stroke={MARKER} strokeDasharray="4 3" label={{ value: m.value, position: m.position, dy: m.dy, fontSize: 12, fill: '#64748b' }} />
        ))}
        {today && <ReferenceDot x={today.age} y={today.value} r={5} fill={split === null ? LANDSCAPE_HEX.capital : OTHER} stroke="#fff" strokeWidth={2} />}
      </ComposedChart>
    </ResponsiveContainer>
    {split !== null || hasSsa ? (
      <div data-split-legend className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-slate-500">
        {split !== null ? (
          <>
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: LANDSCAPE_HEX.capital }} />401k</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: OTHER }} />Other investments</span>
          </>
        ) : null}
        {hasSsa ? (
          <span className="inline-flex items-center gap-1.5"><span className="w-4 border-t-2 border-dashed" style={{ borderColor: SSA }} />SSA benefit a year (right axis)</span>
        ) : null}
      </div>
    ) : null}
    </div>
  );
}
