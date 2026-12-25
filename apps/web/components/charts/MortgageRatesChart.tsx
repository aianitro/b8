'use client';

// Mortgage rates (MR1) — the two published histories on one time axis, in the "Refinance rates" dialog.
// Not a general chart wrapper: it draws what `ratesChartView` (lib/domain/mortgageRates.ts) prepared and
// decides nothing about the data. The range is a choice over data already loaded, so it asks nothing.
//
// STRAIGHT SEGMENTS, ACROSS THE OTHER SERIES' DATES. Both series share one list of rows, and most rows
// have a reading of the daily series only. `connectNulls` joins a series' consecutive readings over the
// rows that are not its own; nothing is filled in, and the tooltip names only what was published that day.
//
// TWO NEUTRALS AND A DASH. Every other hex in `chartColors` carries a meaning (blue is the operational
// landscape, green money in, red over budget) and a national rate is none of them. The lines differ by
// shade AND by dash, and the legend shows both beside each name, so they can be told apart without colour.
//
// ONLY WHAT IS IN THE WINDOW IS DRAWN OR NAMED. The window ends at the newest reading of either series, so
// one that stopped long before the other can have nothing in it. A legend entry for it would promise a line
// that is not there; a sentence says so instead, and it is back on a longer range.
//
// No dot on a reading: thousands of them would be a smear. The exception is a series with a single
// reading in the window, which has no segment and would otherwise be invisible.

import { useState } from 'react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { MortgageSeries } from '@b8/contracts/mortgageRates';
import { NEUTRAL_HEX, NEUTRAL_STRONG_HEX } from '@/lib/chartColors';
import {
  dateTicks, MORTGAGE_SERIES_INFO, rateTicks, ratesChartView, type AxisTick, type RatesRange, type RatesRow,
} from '@/lib/domain/mortgageRates';

const LINES = [
  { id: 'OBMMIC30YF', key: 'daily', stroke: NEUTRAL_STRONG_HEX, dash: undefined },
  { id: 'MORTGAGE30US', key: 'weekly', stroke: NEUTRAL_HEX, dash: '6 4' },
] as const;

const RANGES: readonly { range: RatesRange; label: string }[] = [
  { range: '1y', label: '1 year' },
  { range: '5y', label: '5 years' },
  { range: 'all', label: 'All' },
];

/** Our ticks as Recharts takes them. Its own land on uneven values, and on several dates of one year. */
const ticksOf = (ticks: AxisTick[]) => ({
  ticks: ticks.map((t) => t.value),
  tickFormatter: (value: number) => ticks.find((t) => t.value === value)?.label ?? '',
});

/** The date, then a line for each series that published a reading that day. */
function RatesTip({ active, payload }: { active?: boolean; payload?: readonly { payload?: unknown }[] }) {
  const row = active ? (payload?.[0]?.payload as RatesRow | undefined) : undefined;
  if (!row) return null;
  return (
    <div data-rates-tip className="rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs shadow-sm">
      <div className="text-gray-500">{row.date}</div>
      {LINES.map(({ id, key }) => {
        const reading = row[key];
        return reading && (
          <div key={id} className="text-gray-600">
            {MORTGAGE_SERIES_INFO[id].name} <span className="font-mono font-semibold text-gray-900">{reading.text}%</span>
          </div>
        );
      })}
    </div>
  );
}

export default function MortgageRatesChart({ series, phone }: { series: readonly MortgageSeries[]; phone: boolean }) {
  const [range, setRange] = useState<RatesRange>('1y');
  const view = ratesChartView(series, range);
  if (view === null) return null;
  const available = LINES.filter(({ id }) => series.some((s) => s.id === id && s.status === 'ok'));
  const drawn = available.filter(({ key }) => view.rows.some((row) => row[key]));
  const outside = available.filter((line) => !drawn.includes(line));
  return (
    <div data-rates-chart>
      <div data-rates-range role="group" aria-label="Rate history range" className="mb-3 flex gap-1.5">
        {RANGES.map((r) => (
          <button key={r.range} type="button" aria-pressed={range === r.range} onClick={() => setRange(r.range)}
            className={`rounded px-3 py-1.5 text-xs ${range === r.range ? 'bg-gray-900 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
            {r.label}
          </button>
        ))}
      </div>
      <ResponsiveContainer width="100%" height={phone ? 200 : 260}>
        <LineChart data={view.rows} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" vertical={false} />
          <XAxis dataKey="x" type="number" domain={view.xDomain} allowDataOverflow
            {...ticksOf(dateTicks(view.xDomain))} tick={{ fontSize: 11, fill: NEUTRAL_HEX }}
            axisLine={false} tickLine={false} minTickGap={24} />
          <YAxis type="number" domain={view.yDomain} allowDataOverflow
            {...ticksOf(rateTicks(view.yDomain))} tick={{ fontSize: 11, fill: NEUTRAL_HEX }} axisLine={false} tickLine={false} width={52} />
          <Tooltip content={RatesTip} cursor={{ stroke: NEUTRAL_HEX }} />
          {drawn.map(({ id, key, stroke, dash }) => (
            <Line key={id} name={MORTGAGE_SERIES_INFO[id].name} dataKey={(row: RatesRow) => row[key]?.y} type="linear"
              stroke={stroke} strokeWidth={2} strokeDasharray={dash} connectNulls isAnimationActive={false}
              dot={view.rows.filter((row) => row[key]).length === 1 ? { r: 3.5, fill: stroke, strokeWidth: 0 } : false} />
          ))}
        </LineChart>
      </ResponsiveContainer>
      <ul data-rates-legend className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-gray-600">
        {drawn.map(({ id, stroke, dash }) => (
          <li key={id} className="flex items-center gap-2">
            <svg aria-hidden="true" width="28" height="8" className="shrink-0">
              <line x1="0" y1="4" x2="28" y2="4" stroke={stroke} strokeWidth="2" strokeDasharray={dash} />
            </svg>
            {MORTGAGE_SERIES_INFO[id].name}
          </li>
        ))}
      </ul>
      {outside.map(({ id }) => (
        <p key={id} data-rates-outside={id} className="mt-1 text-xs text-gray-500">{MORTGAGE_SERIES_INFO[id].name}: no readings in this range.</p>
      ))}
    </div>
  );
}
