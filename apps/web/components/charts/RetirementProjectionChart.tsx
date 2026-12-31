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
// SSA TRACK (owner 2026-12-31, supersedes the right-axis SSA line of RT9a/RT9b, "quite brutal"): the Social Security benefit
// is drawn on a slim track UNDER the chart that shares its age axis, not as a line over the bands on a second axis. A
// benefit of tens of thousands a year has nothing to say on a scale of millions, a dual axis invites a false comparison,
// and the line kept crossing the bands and the marker labels. The track is a soft blue area from the first point that
// carries a figure, labelled once with that point's monthly amount. The track uses the main chart's side margins and left
// axis width, so its ages line up with the plot above. With no benefit in force no point carries `ssa`, and no track is
// drawn.
// RT10 TOOLTIP (owner 2026-12-31, plan/tasks/RT10-retirement-tooltip-sources): every chart, one band or two, now shares one
// tooltip body (`RetirementTipBody`) with a Balances section (the pools that hold at least a dollar at that point, Total
// only beside two of them) and a Source section (where the spending of the next twelve months, or of the months left, comes
// from, with whole-number shares that add to 100). The single-band chart's old "Projected" line is gone: its one Balances
// line names the pool instead. The Social Security sentence stays last.
// RT11 ONE SSA FIGURE (plan/tasks/RT11-retirement-ssa-full-benefit, owner D1-D3): a benefit above the spend is now saved
// into the other investments, and the point's `ssa` is the FULL benefit of the window starting at that point (the same
// window as Source, counting only the months from the first withdrawal). The Source "Social Security" line, the sentence
// and the track all show that one number, so the three can never disagree. The sentence says "a year" only for a twelve-
// month window and "over the next N months" otherwise, with the window's average month beside it (`ssaMonthlyCents`).
// "Claims SSA" and "Runs out" are drawn from one small list, each with its own fixed position, row and label, so the
// source keeps the three ReferenceLine elements RT1-U1 pins (that test, frozen since RT2, counts the elements written in
// this file).

import { Area, AreaChart, CartesianGrid, ComposedChart, ReferenceArea, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { LANDSCAPE_HEX } from '@/lib/chartColors';
import { ssaMonthlyCents, type RetirementChartGap, type RetirementChartMarker, type RetirementChartPoint, type RetirementChartSplit } from '@/lib/retirementView';

const fmt = (v: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(v);

/** Short y-axis money: thousands as "k", millions as "M" with one decimal. */
const axisMoney = (v: number) => (Math.abs(v) >= 1_000_000 ? `$${(v / 1_000_000).toFixed(1)}M` : `$${(v / 1000).toFixed(0)}k`);

const MARKER = '#94a3b8'; // slate-400
/** RT9: how far above the bottom row the "Claims SSA" label sits, in px (negative is up), so it never shares a row. */
const CLAIMS_ROW_DY = -20;
const SSA = LANDSCAPE_HEX.operational; // blue-500: the Social Security track under the chart
/** The main chart's left axis width and right margin, shared with the SSA track so their ages line up. */
const Y_AXIS_W = 56;
const RIGHT_M = 16;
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
  const labelOf = (age: unknown) => points.find((p) => p.age === Number(age))?.label ?? `Age ${String(age)}`;

  return (
    <div>
    <ResponsiveContainer width="100%" height={260}>
      <ComposedChart data={points} margin={{ top: 24, right: RIGHT_M, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
        <XAxis
          dataKey="age" type="number" domain={domain} ticks={ticks} allowDecimals={false}
          tick={{ fontSize: 12, fill: '#94a3b8' }} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={8}
        />
        <YAxis domain={[0, 'auto']} tick={{ fontSize: 12, fill: '#94a3b8' }} tickFormatter={axisMoney} axisLine={false} tickLine={false} width={Y_AXIS_W} />
        <Tooltip
          content={({ active, payload, label }) => {
            const p = active ? (payload?.[0]?.payload as RetirementChartPoint | undefined) : undefined;
            return p ? <RetirementTipBody point={p} heading={labelOf(label)} /> : null;
          }}
        />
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
    {hasSsa ? <SsaTrack points={points} domain={domain} /> : null}
    {split !== null ? (
      <div data-split-legend className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-slate-500">
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: LANDSCAPE_HEX.capital }} />401k</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: OTHER }} />Other investments</span>
      </div>
    ) : null}
    </div>
  );
}

const SOURCE_NAME = { k401: '401k', ssa: 'Social Security', other: 'Other investments', uncovered: 'Uncovered' } as const;
const SOURCE_COLOUR = { k401: LANDSCAPE_HEX.capital, ssa: SSA, other: OTHER, uncovered: UNCOVERED_TEXT } as const;
/** One tooltip row: name left, amount (and percent) right, never wrapped. */
const ROW = 'flex items-baseline justify-between gap-4 whitespace-nowrap';

/**
 * RT10: the tooltip's body for one point, kept apart from Recharts' hover so a test can render it statically. Sections in
 * order: the point's heading, Balances, Source (only when the point has one), then the Social Security sentence. Every line
 * is a ready fact from the view (`balances`, `source`); this only names and colours them, in the bands' own colours. The
 * box is capped at 300 px so it fits a 390 px phone with room to spare, and each row stays on one line: the longest (all
 * four Source lines, eight-digit amounts, 100%) is well under that cap at 12 px.
 */
export function RetirementTipBody({ point, heading }: { point: RetirementChartPoint; heading: string }) {
  const { source } = point;
  const ssaMonthly = ssaMonthlyCents(point);
  return (
    <div style={TIP_STYLE} className="max-w-[300px] bg-white px-3 py-2">
      <p className="mb-1 text-slate-500">{heading}</p>
      <p className="font-medium text-slate-500">Balances</p>
      {point.balances.map((l) =>
        l.key === 'total' ? (
          <p key={l.key} className={`${ROW} font-semibold text-slate-900`}><span>Total</span><span className="tabular-nums">{fmt(l.cents / 100)}</span></p>
        ) : (
          <p key={l.key} className={ROW} style={{ color: SOURCE_COLOUR[l.key] }}><span>{SOURCE_NAME[l.key]}</span><span className="tabular-nums">{fmt(l.cents / 100)}</span></p>
        )
      )}
      {source === undefined ? null : (
        <>
          <p className={`mt-1 ${ROW} font-medium text-slate-500`}>
            <span>Source</span><span className="font-normal text-slate-400">next {source.months} month{source.months === 1 ? '' : 's'}</span>
          </p>
          {source.lines.map((l) => (
            <p key={l.key} className={ROW} style={{ color: SOURCE_COLOUR[l.key] }}>
              <span>{SOURCE_NAME[l.key]}</span>
              <span className="tabular-nums">{fmt(l.cents / 100)}<span className="ml-2 inline-block w-9 text-right">{l.percent}%</span></span>
            </p>
          ))}
        </>
      )}
      {point.ssa === undefined || point.ssaMonths === undefined ? null : (
        <p className="mt-1" style={{ color: SSA }}>
          {/* A missing monthly figure is left out, never printed as a zero amount. */}
          {point.ssaMonths !== 12
            ? <>Social Security: {fmt(point.ssa)} over the next {point.ssaMonths} month{point.ssaMonths === 1 ? '' : 's'}{ssaMonthly === null ? null : <> ({fmt(ssaMonthly / 100)} a month)</>}</>
            : ssaMonthly === null
              ? <>Social Security: {fmt(point.ssa)} a year</>
              : <>Social Security: {fmt(point.ssa)} a year ({fmt(ssaMonthly / 100)} a month)</>}
        </p>
      )}
    </div>
  );
}

/**
 * The Social Security track: a 32 px strip under the chart, on the same age axis, whose soft area plots each point's `ssa`
 * (RT11: the window's full benefit, so a partial first or last window is lower). One label on its own row above names it
 * and the first carrying point's monthly figure; it starts at that point, or ends there when it falls in the right half of
 * the axis, so it never runs off the edge.
 */
function SsaTrack({ points, domain }: { points: RetirementChartPoint[]; domain: [number, number] }) {
  const first = points.find((p) => p.ssa !== undefined);
  if (!first || first.ssa === undefined || !(first.ssa > 0)) return null;
  const monthly = ssaMonthlyCents(first);
  const span = domain[1] - domain[0];
  const frac = span > 0 ? Math.min(1, Math.max(0, (first.age - domain[0]) / span)) : 0;
  const plot = `(100% - ${Y_AXIS_W + RIGHT_M}px)`;
  const at = frac <= 0.5
    ? { left: `calc(${Y_AXIS_W}px + ${plot} * ${frac})` }
    : { right: `calc(${RIGHT_M}px + ${plot} * ${1 - frac})` };
  const top = Math.max(0, ...points.map((p) => p.ssa ?? 0));
  return (
    <div data-ssa-track className="relative mt-1">
      <p className="relative h-4 whitespace-nowrap text-xs leading-4 text-slate-500">
        <span className="absolute" style={at}>
          <span className="font-medium" style={{ color: SSA }}>Social Security</span>
          {monthly === null ? null : <> · {fmt(monthly / 100)}/mo</>}
        </span>
      </p>
      <ResponsiveContainer width="100%" height={32}>
        <AreaChart data={points} margin={{ top: 4, right: RIGHT_M, left: 0, bottom: 0 }}>
          <XAxis dataKey="age" type="number" domain={domain} hide />
          <YAxis domain={[0, top]} width={Y_AXIS_W} tick={false} axisLine={false} tickLine={false} />
          <Area
            dataKey="ssa" type="monotone" stroke={SSA} strokeWidth={1.5} fill={SSA} fillOpacity={0.12}
            connectNulls={false} dot={false} activeDot={false} isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute bottom-0 h-px bg-slate-200" style={{ left: Y_AXIS_W, right: RIGHT_M }} />
    </div>
  );
}
