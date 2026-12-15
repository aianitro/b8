'use client';

// Loyalty (P8-42i15) — one membership's balance over time, in the /travel history dialog. Not a
// general chart wrapper: it draws exactly what `historyView` in `lib/domain/loyaltyHistory.ts`
// prepared (one unit's points, both domains, the tick rule) and decides nothing about the data.
//
// A STEP LINE, STEP-AFTER: a balance holds from its reading until the next one, so the level changes
// AT the later reading's date, not along a slope between the two.
//
// THE X AXIS IS TIME: a numeric scale of UTC-midnight milliseconds, so a three-month gap is drawn
// wider than a one-day gap. Category spacing would draw every reading the same distance apart.
// Ticks are formatted in UTC for the same reason the values are made in UTC: no device zone can move a
// calendar day.
//
// EVERY READING IS A VISIBLE POINT, two on one date included, and one reading alone is one point with
// no line. The y position is the only place a balance is a number; the tooltip shows the reading's own
// `formatBalance` text, its date and its source word. Animation is off, so the points are in the
// drawing from the first frame (the screenshot harness counts them).
//
// THE NEUTRAL COLOUR, ON PURPOSE. Every other hex in `chartColors` carries a meaning (blue is the
// operational landscape, green money in, red over budget); a loyalty balance is none of those, so
// the line and its points are `NEUTRAL_HEX`, the file's colour for "no judgment". The grid stroke is
// the `uiux-promax` grid colour.

import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { NEUTRAL_HEX } from '@/lib/chartColors';
import { tickLabel, type HistoryChart, type HistoryPoint } from '@/lib/domain/loyaltyHistory';

/** The tooltip: the reading as the table shows it. */
function ReadingTip({ active, payload }: { active?: boolean; payload?: readonly { payload?: unknown }[] }) {
  const p = active ? (payload?.[0]?.payload as HistoryPoint | undefined) : undefined;
  if (!p) return null;
  return (
    <div data-history-tip className="rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs shadow-sm">
      <div className="text-gray-500">{p.asOf}</div>
      <div className="font-mono font-semibold text-gray-900">{p.balance}</div>
      <div className="text-gray-500">{p.source}</div>
    </div>
  );
}

/** The plot's height in px: the house full-width height from `sm` up, a shorter one on a phone. */
export const HISTORY_CHART_HEIGHT = { wide: 260, phone: 200 } as const;

export default function LoyaltyHistoryChart({ chart, phone }: { chart: HistoryChart; phone: boolean }) {
  return (
    <div data-history-chart>
      <ResponsiveContainer width="100%" height={phone ? HISTORY_CHART_HEIGHT.phone : HISTORY_CHART_HEIGHT.wide}>
        <LineChart data={chart.points} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" vertical={false} />
          <XAxis dataKey="x" type="number" scale="time" domain={chart.xDomain} allowDataOverflow
            tickFormatter={(v: number) => tickLabel(v, chart.tickYears)} tick={{ fontSize: 11, fill: NEUTRAL_HEX }}
            axisLine={false} tickLine={false} minTickGap={24} />
          <YAxis dataKey="y" type="number" domain={chart.yDomain} allowDataOverflow tick={{ fontSize: 11, fill: NEUTRAL_HEX }}
            tickFormatter={(v: number) => v.toLocaleString('en-US', { maximumFractionDigits: chart.unit === 'usd' ? 2 : 0 })} axisLine={false} tickLine={false} width={56} />
          <Tooltip content={ReadingTip} cursor={{ stroke: '#e5e7eb' }} />
          <Line dataKey="y" type="stepAfter" stroke={NEUTRAL_HEX} strokeWidth={2}
            dot={{ r: 3.5, fill: NEUTRAL_HEX, strokeWidth: 0 }} activeDot={{ r: 5 }} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
