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
// the plot and "401k withdrawals" inside its bottom edge: five years apart is under a hundred pixels on a phone, and two
// labels at the same height overlapped there.
//
// RT2: with a yearly spend the axis runs to the depletion instant (or age 100) and a third marker, "Runs out", stands at
// the depletion instant. That instant is the axis's right end, so its label sits inside the plot to the left of the line,
// near the top: a centred label there would be clipped by the right margin, and the top-inside position keeps it off both
// "Retire" (above the plot) and "401k withdrawals" (bottom edge). The value axis starts at 0 explicitly: a drawdown ends
// at exactly 0 and is never drawn below it.

import { Area, CartesianGrid, ComposedChart, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { LANDSCAPE_HEX } from '@/lib/chartColors';
import type { RetirementChartMarker, RetirementChartPoint } from '@/lib/retirementView';

const fmt = (v: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(v);

/** Short y-axis money: thousands as "k", millions as "M" with one decimal. */
const axisMoney = (v: number) => (Math.abs(v) >= 1_000_000 ? `$${(v / 1_000_000).toFixed(1)}M` : `$${(v / 1000).toFixed(0)}k`);

const MARKER = '#94a3b8'; // slate-400

export default function RetirementProjectionChart({
  points,
  markers,
  domain,
}: {
  points: RetirementChartPoint[];
  markers: RetirementChartMarker[];
  domain: [number, number];
}) {
  if (points.length === 0) return null;
  const today = points.find((p) => p.today);
  const ticks: number[] = [];
  for (let a = Math.ceil(domain[0]); a <= domain[1]; a++) ticks.push(a);
  const retire = markers.find((m) => m.label === 'Retire');
  const withdraw = markers.find((m) => m.label === '401k withdrawals');
  const runsOut = markers.find((m) => m.label === 'Runs out');
  const labelOf = (age: unknown) => points.find((p) => p.age === Number(age))?.label ?? `Age ${String(age)}`;

  return (
    <ResponsiveContainer width="100%" height={260}>
      <ComposedChart data={points} margin={{ top: 24, right: 16, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
        <XAxis
          dataKey="age" type="number" domain={domain} ticks={ticks} allowDecimals={false}
          tick={{ fontSize: 12, fill: '#94a3b8' }} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={8}
        />
        <YAxis domain={[0, 'auto']} tick={{ fontSize: 12, fill: '#94a3b8' }} tickFormatter={axisMoney} axisLine={false} tickLine={false} width={56} />
        <Tooltip
          formatter={(v) => [fmt(Number(v)), 'Projected']}
          labelFormatter={labelOf}
          contentStyle={{ border: '1px solid #e2e8f0', borderRadius: '10px', fontSize: 12, boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.05)' }}
        />
        <Area
          dataKey="value" type="monotone" stroke={LANDSCAPE_HEX.capital} strokeWidth={2.5}
          fill={LANDSCAPE_HEX.capital} fillOpacity={0.1} dot={points.length === 1 ? { r: 4 } : false} isAnimationActive={false}
        />
        {retire && (
          <ReferenceLine x={retire.age} stroke={MARKER} strokeDasharray="4 3" label={{ value: 'Retire', position: 'top', fontSize: 12, fill: '#64748b' }} />
        )}
        {withdraw && (
          <ReferenceLine x={withdraw.age} stroke={MARKER} strokeDasharray="4 3" label={{ value: '401k withdrawals', position: 'insideBottomRight', fontSize: 12, fill: '#64748b' }} />
        )}
        {runsOut && (
          <ReferenceLine x={runsOut.age} stroke={MARKER} strokeDasharray="4 3" label={{ value: 'Runs out', position: 'insideTopRight', fontSize: 12, fill: '#64748b' }} />
        )}
        {today && <ReferenceDot x={today.age} y={today.value} r={5} fill={LANDSCAPE_HEX.capital} stroke="#fff" strokeWidth={2} />}
      </ComposedChart>
    </ResponsiveContainer>
  );
}
