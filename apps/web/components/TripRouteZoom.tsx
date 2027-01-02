'use client';

// Travel — zoom, pan and tooltips over the Route map of /travel/[id] (owner 2027-01-01, tweak lane).
//
// A THIN CLIENT WRAPPER AROUND THE SERVER-DRAWN SVG. It never sees the geometry: the svg arrives as `children` (RSC
// payload, not bundle), and this file only finds it in the DOM. Zoom works on the svg's own `viewBox`, so the outlines are
// redrawn crisply at any zoom rather than scaled as a picture. What should keep its size on screen is counter-scaled by
// 1/z: every `stroke-width` and `stroke-dasharray` (hairline outlines, the route's line, a flight's dashes), each numbered
// dot about its centre, and each direction chevron and plane about theirs. So zooming in spreads a cluster of dots apart
// instead of growing them.
//
// Ways in, as on the /travel map (PlacesMapZoom): + / − buttons (about the centre), the wheel by the shared rule in
// `lib/places/zoomRules.ts` (about the pointer), double-click, two-finger pinch, and dragging to pan once zoomed. At 1x a
// one-finger vertical swipe still scrolls the page (`touch-action: pan-y`).
//
// TOOLTIPS. `tips` holds one tip per dot, keyed by the dot's drawn text ("3" or "1,5" when a point is visited twice): each
// stop at that point with its number, flag or tree, name and own date. A mouse shows it by hovering a dot; a finger by
// tapping, which takes the nearest dot within `TAP_REACH`. Zooming, panning, Escape, leaving the map or tapping elsewhere
// hides it. The tip holds no link and is hidden from assistive technology: the legend under the map says the same.
//
// EDGE MARKS (TR1as3, plan/tasks/TR1as3-route-focus/SPEC.md F9, Z2). A focused Route also draws an edge mark where a leg
// leaves the crop (`[data-route-edge]`, its far point's stop numbers in `data-stops`). It is counter-scaled like a dot, about
// its glyph (`[data-edge-glyph]`, which sits on the crop's border) rather than about the glyph and label together, so the
// glyph stays on the end of its arc; and it shows the far point's tip on hover or tap, keyed by `data-stops`. Two marks can
// share a key (two inside stops toward one far point), so the tip is placed at the mark that was hovered or tapped. The
// locator inset is HTML after the svg and is never collected: the first svg is the map.

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Minus, Plus, RotateCcw } from 'lucide-react';
import { wheelDecision } from '@/lib/places/zoomRules';
import { PIN_TREE_PATH } from '@/lib/places/pinGlyph';

/** One stop in a dot's tooltip, prepared on the server from the Route's stops. */
export interface RouteTipStop {
  n: number;
  label: string;
  dateLabel: string | null;
  /** The country's flag, or null (a tree for a park, nothing for a state). */
  flag: string | null;
  tree: boolean;
}

/** The Route's own ceiling: a trip's crop is already tight, so it needs far less than the world map's 32x. */
export const ROUTE_MAX_ZOOM = 8;
const BUTTON_STEP = 2;
const TAP_REACH = 24;
const TIP_GAP = 6;

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

interface Marks {
  svg: SVGSVGElement;
  base: { x: number; y: number; w: number; h: number };
  widths: { el: Element; w: number }[];
  dashes: { el: Element; d: number[] }[];
  /** Elements counter-scaled about a centre, with the transform they were drawn with. */
  pinned: { el: Element; cx: number; cy: number; orig: string | null }[];
}

function collect(root: HTMLElement): Marks | null {
  const svg = root.querySelector('svg');
  const vb = svg?.getAttribute('viewBox')?.split(/\s+/).map(Number);
  if (!svg || !vb || vb.length !== 4 || vb.some((v) => !Number.isFinite(v))) return null;
  const widths = [...svg.querySelectorAll('[stroke-width]')].map((el) => ({ el, w: Number(el.getAttribute('stroke-width')) }));
  const dashes = [...svg.querySelectorAll('[stroke-dasharray]')]
    .map((el) => ({ el, d: (el.getAttribute('stroke-dasharray') ?? '').split(/[\s,]+/).map(Number) }));
  const pinned: Marks['pinned'] = [];
  for (const g of svg.querySelectorAll('[data-route-dot]')) {
    const c = g.querySelector('circle');
    if (c) pinned.push({ el: g, cx: Number(c.getAttribute('cx')), cy: Number(c.getAttribute('cy')), orig: g.getAttribute('transform') });
  }
  for (const el of svg.querySelectorAll<SVGGraphicsElement>('[data-route-dir],[data-route-plane]')) {
    const b = el.getBBox();
    const m = el.transform.baseVal.consolidate()?.matrix;
    const p = new DOMPoint(b.x + b.width / 2, b.y + b.height / 2);
    const at = m ? p.matrixTransform(m) : p;
    pinned.push({ el, cx: at.x, cy: at.y, orig: el.getAttribute('transform') });
  }
  for (const g of svg.querySelectorAll<SVGGraphicsElement>('[data-route-edge]')) {
    const glyph = g.querySelector<SVGGraphicsElement>('[data-edge-glyph]');
    if (!glyph) continue;
    const b = glyph.getBBox();
    const m = glyph.transform.baseVal.consolidate()?.matrix;
    const p = new DOMPoint(b.x + b.width / 2, b.y + b.height / 2);
    const at = m ? p.matrixTransform(m) : p;
    pinned.push({ el: g, cx: at.x, cy: at.y, orig: g.getAttribute('transform') });
  }
  return { svg, base: { x: vb[0], y: vb[1], w: vb[2], h: vb[3] }, widths, dashes, pinned };
}

export default function TripRouteZoom({ children, tips }: { children: ReactNode; tips: Record<string, RouteTipStop[]> }) {
  const box = useRef<HTMLDivElement>(null);
  const marks = useRef<Marks | null>(null);
  /** The zoom and the view's top-left corner, in svg units. */
  const view = useRef({ z: 1, x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const tipBox = useRef<HTMLDivElement>(null);
  const [tipKey, setTipKey] = useState<string | null>(null);
  /** TR1as3: the edge mark last hovered or tapped, so a tip shared by two marks opens at the right one. */
  const edgeAt = useRef<Element | null>(null);
  const tip = tipKey === null ? undefined : tips[tipKey];

  const apply = useCallback((z: number, x: number, y: number) => {
    const m = marks.current;
    if (!m) return;
    const { base } = m;
    const nz = clamp(z, 1, ROUTE_MAX_ZOOM);
    const w = base.w / nz;
    const h = base.h / nz;
    const nx = clamp(x, base.x, base.x + base.w - w);
    const ny = clamp(y, base.y, base.y + base.h - h);
    view.current = { z: nz, x: nx, y: ny };
    m.svg.setAttribute('viewBox', `${nx} ${ny} ${w} ${h}`);
    for (const { el, w: sw } of m.widths) el.setAttribute('stroke-width', String(sw / nz));
    for (const { el, d } of m.dashes) el.setAttribute('stroke-dasharray', d.map((v) => v / nz).join(' '));
    for (const { el, cx, cy, orig } of m.pinned) {
      if (nz === 1) {
        if (orig === null) el.removeAttribute('transform'); else el.setAttribute('transform', orig);
      } else {
        el.setAttribute('transform', `translate(${cx} ${cy}) scale(${1 / nz}) translate(${-cx} ${-cy})${orig ? ` ${orig}` : ''}`);
      }
    }
    m.svg.style.touchAction = nz > 1 ? 'none' : 'pan-y';
    m.svg.style.cursor = nz > 1 ? 'grab' : '';
    setZoom(nz);
    setTipKey(null);
  }, []);

  /** Scale by `factor` keeping the svg pixel point (px, py) still. */
  const zoomAt = useCallback((factor: number, px: number, py: number) => {
    const m = marks.current;
    if (!m) return;
    const cw = m.svg.clientWidth || 1;
    const ch = m.svg.clientHeight || 1;
    const { z, x, y } = view.current;
    const nz = clamp(z * factor, 1, ROUTE_MAX_ZOOM);
    const ux = x + (px / cw) * (m.base.w / z);
    const uy = y + (py / ch) * (m.base.h / z);
    apply(nz, ux - (px / cw) * (m.base.w / nz), uy - (py / ch) * (m.base.h / nz));
  }, [apply]);

  const zoomCentre = useCallback((factor: number) => {
    const s = marks.current?.svg;
    if (s) zoomAt(factor, s.clientWidth / 2, s.clientHeight / 2);
  }, [zoomAt]);

  // Above the dot, or below it when there is no room, kept within the map's width.
  useLayoutEffect(() => {
    const el = tipBox.current;
    const edge = edgeAt.current;
    const dot = tipKey === null ? null
      : edge !== null && edge.getAttribute('data-stops') === tipKey ? edge : dotOf(marks.current?.svg, tipKey);
    if (!el || !dot || !box.current) return;
    const b = box.current.getBoundingClientRect();
    const r = dot.getBoundingClientRect();
    const above = r.top - b.top - TIP_GAP - el.offsetHeight;
    el.style.left = `${clamp((r.left + r.right) / 2 - b.left - el.offsetWidth / 2, 0, Math.max(0, b.width - el.offsetWidth))}px`;
    el.style.top = `${above >= 0 ? above : r.bottom - b.top + TIP_GAP}px`;
  }, [tipKey, tips]);

  useEffect(() => {
    if (!box.current) return;
    const m = collect(box.current);
    if (!m) return;
    marks.current = m;
    view.current = { z: 1, x: m.base.x, y: m.base.y };
    const svg = m.svg;
    svg.style.touchAction = 'pan-y';
    const local = (e: { clientX: number; clientY: number }) => {
      const r = svg.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const keyOf = (el: Element | null) => {
      const edge = el?.closest('[data-route-edge]') ?? null;
      if (edge !== null) { edgeAt.current = edge; return edge.getAttribute('data-stops'); }
      return el?.closest('[data-route-dot]')?.querySelector('text')?.textContent ?? null;
    };
    const pointers = new Map<number, { x: number; y: number }>();
    let mouse = true;

    const onHover = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || e.buttons !== 0) return;
      setTipKey(keyOf(e.target as Element));
    };
    const onTap = (e: MouseEvent) => {
      if (mouse) return;
      let nearest: Element | null = null;
      let reach = TAP_REACH;
      for (const dot of svg.querySelectorAll('[data-route-dot],[data-route-edge]')) {
        const r = dot.getBoundingClientRect();
        const d = Math.hypot(e.clientX - (r.left + r.right) / 2, e.clientY - (r.top + r.bottom) / 2);
        if (d <= reach) { reach = d; nearest = dot; }
      }
      setTipKey(keyOf(nearest));
    };
    const onLeave = (e: PointerEvent) => { if (e.pointerType === 'mouse') setTipKey(null); };
    const onAnyDown = (e: PointerEvent) => {
      mouse = e.pointerType === 'mouse';
      if (!svg.contains(e.target as Node)) setTipKey(null);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setTipKey(null); };

    let lastScroll = -Infinity;
    let lastCapture = -Infinity;
    const onScroll = (e: Event) => { lastScroll = e.timeStamp; };
    const onWheel = (e: WheelEvent) => {
      const decision = wheelDecision({
        deltaX: e.deltaX, deltaY: e.deltaY, deltaMode: e.deltaMode,
        ctrlKey: e.ctrlKey, metaKey: e.metaKey, shiftKey: e.shiftKey, z: view.current.z,
        msSinceWindowScroll: e.timeStamp - lastScroll, msSinceCapture: e.timeStamp - lastCapture,
      });
      if (!decision.capture) return;
      e.preventDefault();
      lastCapture = e.timeStamp;
      if (decision.factor === 1) return;
      const at = local(e);
      zoomAt(decision.factor, at.x, at.y);
    };
    const onDblClick = (e: MouseEvent) => { const at = local(e); zoomAt(BUTTON_STEP, at.x, at.y); };
    const onDown = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      pointers.set(e.pointerId, local(e));
      if (pointers.size === 2 || view.current.z > 1) {
        for (const id of pointers.keys()) {
          try { svg.setPointerCapture(id); } catch { /* the pointer already ended */ }
        }
      }
      if (view.current.z > 1) svg.style.cursor = 'grabbing';
    };
    const onMove = (e: PointerEvent) => {
      const prev = pointers.get(e.pointerId);
      if (!prev) return;
      const now = local(e);
      const { z, x, y } = view.current;
      const perPx = m.base.w / z / (svg.clientWidth || 1);
      if (pointers.size === 1) {
        if (z > 1) apply(z, x - (now.x - prev.x) * perPx, y - (now.y - prev.y) * perPx);
      } else if (pointers.size === 2) {
        const other = [...pointers.entries()].find(([id]) => id !== e.pointerId)![1];
        const before = Math.hypot(prev.x - other.x, prev.y - other.y);
        const after = Math.hypot(now.x - other.x, now.y - other.y);
        if (before > 0) {
          const mid = { x: (now.x + other.x) / 2, y: (now.y + other.y) / 2 };
          const prevMid = { x: (prev.x + other.x) / 2, y: (prev.y + other.y) / 2 };
          // Pan by the midpoint's travel, then scale about the new midpoint.
          apply(z, x - (mid.x - prevMid.x) * perPx, y - (mid.y - prevMid.y) * perPx);
          zoomAt(after / before, mid.x, mid.y);
        }
      }
      pointers.set(e.pointerId, now);
    };
    const onUp = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      if (pointers.size === 0 && view.current.z > 1) svg.style.cursor = 'grab';
    };

    svg.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('scroll', onScroll, { capture: true, passive: true });
    svg.addEventListener('dblclick', onDblClick);
    svg.addEventListener('pointerdown', onDown);
    svg.addEventListener('pointermove', onMove);
    svg.addEventListener('pointerup', onUp);
    svg.addEventListener('pointercancel', onUp);
    svg.addEventListener('pointermove', onHover);
    svg.addEventListener('pointerleave', onLeave);
    svg.addEventListener('click', onTap);
    document.addEventListener('pointerdown', onAnyDown, true);
    document.addEventListener('keydown', onKey);
    return () => {
      svg.removeEventListener('wheel', onWheel);
      window.removeEventListener('scroll', onScroll, { capture: true });
      svg.removeEventListener('dblclick', onDblClick);
      svg.removeEventListener('pointerdown', onDown);
      svg.removeEventListener('pointermove', onMove);
      svg.removeEventListener('pointerup', onUp);
      svg.removeEventListener('pointercancel', onUp);
      svg.removeEventListener('pointermove', onHover);
      svg.removeEventListener('pointerleave', onLeave);
      svg.removeEventListener('click', onTap);
      document.removeEventListener('pointerdown', onAnyDown, true);
      document.removeEventListener('keydown', onKey);
      // A refresh re-renders the svg from the server; put this one back as drawn in case React keeps the node.
      apply(1, m.base.x, m.base.y);
      marks.current = null;
    };
  }, [apply, zoomAt]);

  const btn = 'flex h-8 w-8 items-center justify-center bg-white text-gray-600 hover:bg-gray-50 hover:text-gray-900 disabled:cursor-default disabled:text-gray-300 disabled:hover:bg-white';
  return (
    <div ref={box} data-route-zoom="" className="relative w-full max-w-[480px] select-none">
      {children}
      <div className="absolute right-2 top-2 flex flex-col gap-1.5">
        <div className="flex flex-col divide-y divide-gray-200 overflow-hidden rounded-md border border-gray-200 shadow-sm">
          <button type="button" data-zoom="in" aria-label="Zoom in" title="Zoom in" className={btn}
            disabled={zoom >= ROUTE_MAX_ZOOM} onClick={() => zoomCentre(BUTTON_STEP)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>
          <button type="button" data-zoom="out" aria-label="Zoom out" title="Zoom out" className={btn}
            disabled={zoom <= 1} onClick={() => zoomCentre(1 / BUTTON_STEP)}>
            <Minus className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        {zoom > 1 ? (
          <button type="button" data-zoom="reset" aria-label="Reset zoom" title="Reset zoom"
            className={`${btn} rounded-md border border-gray-200 shadow-sm`} onClick={() => { const b = marks.current?.base; if (b) apply(1, b.x, b.y); }}>
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : null}
      </div>
      {tip ? (
        <div ref={tipBox} data-route-tip={tipKey} aria-hidden="true"
          className="pointer-events-none absolute left-0 top-0 z-20 w-max max-w-[min(16rem,100%)] space-y-0.5 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs text-gray-600 shadow-md">
          {tip.map((s) => (
            <p key={s.n} className="flex min-w-0 items-start gap-1.5">
              <span className="w-4 shrink-0 text-right font-semibold tabular-nums text-gray-500">{s.n}</span>
              {s.flag !== null ? <span className="shrink-0">{s.flag}</span> : null}
              {s.tree ? <svg width={9} height={12} viewBox="0 0 24 33" className="mt-0.5 shrink-0 text-emerald-600"><path d={PIN_TREE_PATH} fill="currentColor" /></svg> : null}
              <span className="min-w-0 break-words">
                <span className="font-medium text-gray-900">{s.label}</span>
                {s.dateLabel !== null ? <span className="text-gray-500"> · {s.dateLabel}</span> : null}
              </span>
            </p>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function dotOf(svg: SVGSVGElement | undefined, key: string): Element | null {
  if (!svg) return null;
  for (const g of svg.querySelectorAll('[data-route-dot]')) if (g.querySelector('text')?.textContent === key) return g;
  return null;
}
