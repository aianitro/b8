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
// both amounts plus the total in the tooltip. The bands are the point's value times each share (see `RetirementChartSplit`),
// so the top edge is exactly the single-series line it replaces.

import { Area, CartesianGrid, ComposedChart, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { LANDSCAPE_HEX } from '@/lib/chartColors';
import type { RetirementChartMarker, RetirementChartPoint, RetirementChartSplit } from '@/lib/retirementView';

const fmt = (v: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(v);

/** Short y-axis money: thousands as "k", millions as "M" with one decimal. */
const axisMoney = (v: number) => (Math.abs(v) >= 1_000_000 ? `$${(v / 1_000_000).toFixed(1)}M` : `$${(v / 1000).toFixed(0)}k`);

const MARKER = '#94a3b8'; // slate-400
const OTHER = '#14b8a6'; // teal-500: other investments, beside the 401k's capital violet

const TIP_STYLE = { border: '1px solid #e2e8f0', borderRadius: '10px', fontSize: 12, boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.05)' };

export default function RetirementProjectionChart({
  points,
  split = null,
  markers,
  domain,
}: {
  points: RetirementChartPoint[];
  split?: RetirementChartSplit | null;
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
  const labelOf = (age: unknown) => points.find((p) => p.age === Number(age))?.label ?? `Age ${String(age)}`;
  const data = split === null ? points : points.map((p) => ({ ...p, k401: p.value * split.k401Share, other: p.value * (1 - split.k401Share) }));

  return (
    <>
    <ResponsiveContainer width="100%" height={260}>
      <ComposedChart data={data} margin={{ top: 24, right: 16, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
        <XAxis
          dataKey="age" type="number" domain={domain} ticks={ticks} allowDecimals={false}
          tick={{ fontSize: 12, fill: '#94a3b8' }} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={8}
        />
        <YAxis domain={[0, 'auto']} tick={{ fontSize: 12, fill: '#94a3b8' }} tickFormatter={axisMoney} axisLine={false} tickLine={false} width={56} />
        {split === null ? (
          <Tooltip
            formatter={(v) => [fmt(Number(v)), 'Projected']}
            labelFormatter={labelOf}
            contentStyle={TIP_STYLE}
          />
        ) : (
          <Tooltip
            content={({ active, payload, label }) => {
              const p = active ? (payload?.[0]?.payload as (typeof data)[number] & { k401: number; other: number } | undefined) : undefined;
              if (!p) return null;
              return (
                <div style={TIP_STYLE} className="bg-white px-3 py-2">
                  <p className="mb-1 text-slate-500">{labelOf(label)}</p>
                  <p style={{ color: OTHER }}>Other investments: {fmt(p.other)}</p>
                  <p style={{ color: LANDSCAPE_HEX.capital }}>401k: {fmt(p.k401)}</p>
                  <p className="mt-1 font-semibold text-slate-900">Total: {fmt(p.value)}</p>
                </div>
              );
            }}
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
        {retire && (
          <ReferenceLine x={retire.age} stroke={MARKER} strokeDasharray="4 3" label={{ value: 'Retire', position: 'top', fontSize: 12, fill: '#64748b' }} />
        )}
        {withdraw && (
          <ReferenceLine x={withdraw.age} stroke={MARKER} strokeDasharray="4 3" label={{ value: 'Withdrawals', position: 'insideBottomRight', fontSize: 12, fill: '#64748b' }} />
        )}
        {runsOut && (
          <ReferenceLine x={runsOut.age} stroke={MARKER} strokeDasharray="4 3" label={{ value: 'Runs out', position: 'insideTopRight', fontSize: 12, fill: '#64748b' }} />
        )}
        {today && <ReferenceDot x={today.age} y={today.value} r={5} fill={split === null ? LANDSCAPE_HEX.capital : OTHER} stroke="#fff" strokeWidth={2} />}
      </ComposedChart>
    </ResponsiveContainer>
    {split !== null ? (
      <div data-split-legend className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-slate-500">
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: LANDSCAPE_HEX.capital }} />401k</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: OTHER }} />Other investments</span>
      </div>
    ) : null}
    </>
  );
}
