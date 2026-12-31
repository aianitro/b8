'use client';

// Places — zoom and pan for the map (owner 2026-12-16). A thin client wrapper around the server-
// rendered map: it never sees the geometry (PL1-UI7), it only finds the map box (`[data-map]`) and
// the layer inside it (`[data-zoom-layer]`) and moves that layer with a CSS transform.
//
// Ways in: the + / − buttons (zoom about the centre), the mouse wheel and a trackpad pinch or
// ctrl/⌘ + wheel (about the pointer), a double-click (about the point), two-finger pinch on a phone,
// and dragging to pan once zoomed in. While the map is at 1× a one-finger vertical swipe still
// scrolls the page (`touch-action: pan-y`); once zoomed the map takes every touch.
//
// THE PLAIN WHEEL (PL3, owner 2026-12-26). Zooming used to need ctrl/⌘, which few people find. Now a
// plain wheel zooms too, by the rule in `lib/places/zoomRules.ts` (`wheelDecision`), which also says
// when the wheel is left to the page: at 1× a wheel down scrolls the page, and a wheel up just after
// the page scrolled is taken as momentum, not a zoom. This file only measures the two time gaps from
// event timestamps (the window's last `scroll`, the map's last captured wheel) and obeys the answer.
//
// CITIES (PL3). The server draws every city level; this wrapper only sets `data-city-level` on the
// zoom layer from `cityLevel(z)`, and CSS shows the levels up to it. It imports the rules module and
// no city or geometry data, so the city list never enters a client bundle (PL3-W6).
//
// The layer publishes its scale as `--map-z`, so the pins (counter-scaled) keep their fixed size
// and the outlines keep their hairline stroke at any zoom.
//
// TOOLTIPS (owner 2026-12-24). `tips` holds one tip per pin row, keyed by `data-pin-row`. A mouse shows
// it by hovering a pin; a finger by tapping, which takes the nearest pin within `TAP_REACH` because a
// pin is smaller than a fingertip. Panning, zooming, Escape, leaving the map or tapping elsewhere hides
// it. It sits outside the clipped map box so an edge pin's tip is not cut off. The map is one image to
// assistive technology and the lists below it carry the same facts as text.
//
// DRILL-DOWN (owner 2026-12-26). Each line whose fact names a travel item links to `/travel/<id>`, so
// the tip takes the pointer: a mouse hide waits `HIDE_DELAY` and is cancelled once the pointer is on the
// tip, so it can cross the gap from pin to tip; a press on the tip never counts as "tapping elsewhere".
//
// OUTLINE TIPS (owner 2026-12-29). Off any pin, hovering a country (World) or a state (US) shows its tip,
// keyed `outline-<code>` from the outline's `data-outline`, just above the point where the pointer met it;
// a tap with no pin in reach shows it above the tap. Its lines link their travel items like a pin's, so it
// stays where it opened and leaves as a pin's does: moving off the region waits `HIDE_DELAY`, cancelled on
// the tip, and only then can the next region's tip open. A region nobody went to or plans offers "Plan a trip",
// which opens /travel's Add form with that place on it (owner 2026-12-29, `lib/travel/planEvent.ts`). Moving onto a pin switches to the pin's tip at once.

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { CalendarPlus, Minus, Plus, RotateCcw } from 'lucide-react';
import { announcePlanPlace } from '@/lib/travel/planEvent';
import type { PinTip } from '@/lib/places/pinTips';
import { MAX_ZOOM, cityLevel, wheelDecision } from '@/lib/places/zoomRules';

const BUTTON_STEP = 2;
const TAP_REACH = 24;
const TIP_GAP = 6;
const HIDE_DELAY = 300;
const OUTLINE = 'outline-';
/**
 * A drawn pin: a place's one split glyph (or its hidden per-member markers), or, since PL4, a city's
 * diamond, whose row is keyed and tipped like any other; since 2026-12-30 also a grey open-park tree.
 */
const PIN = '[data-pin-glyph],[data-plan-pin-glyph],[data-pin],[data-plan-pin],[data-city-pin],[data-open-park-glyph]';

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

export default function PlacesMapZoom({ children, tips }: { children: ReactNode; tips: Record<string, PinTip> }) {
  const box = useRef<HTMLDivElement>(null);
  const t = useRef({ z: 1, x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const tipBox = useRef<HTMLDivElement>(null);
  const [tipKey, setTipKey] = useState<string | null>(null);
  const tip = tipKey === null ? undefined : tips[tipKey];
  const shownKey = useRef<string | null>(null);
  /** Where an outline tip points, in the wrapper box's pixels. */
  const point = useRef({ x: 0, y: 0 });
  useLayoutEffect(() => { shownKey.current = tipKey; }, [tipKey]);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const keepTip = useCallback(() => {
    if (hideTimer.current !== null) clearTimeout(hideTimer.current);
    hideTimer.current = null;
  }, []);
  const hideTipSoon = useCallback(() => {
    keepTip();
    hideTimer.current = setTimeout(() => {
      hideTimer.current = null;
      // React's onPointerEnter on the tip can run before the map's native pointerleave schedules this.
      if (!tipBox.current?.matches(':hover')) setTipKey(null);
    }, HIDE_DELAY);
  }, [keepTip]);
  useEffect(() => keepTip, [keepTip]);

  const parts = useCallback(() => {
    const vp = box.current?.querySelector<HTMLElement>('[data-map]');
    const layer = vp?.querySelector<HTMLElement>('[data-zoom-layer]');
    return vp && layer ? { vp, layer } : null;
  }, []);

  const apply = useCallback((z: number, x: number, y: number) => {
    const p = parts();
    if (!p) return;
    const w = p.vp.clientWidth;
    const h = p.vp.clientHeight;
    const nz = clamp(z, 1, MAX_ZOOM);
    const nx = clamp(x, w - w * nz, 0);
    const ny = clamp(y, h - h * nz, 0);
    t.current = { z: nz, x: nx, y: ny };
    p.layer.style.transform = nz === 1 ? '' : `translate(${nx}px, ${ny}px) scale(${nz})`;
    p.layer.style.setProperty('--map-z', String(nz));
    p.layer.setAttribute('data-city-level', String(cityLevel(nz)));
    p.vp.style.touchAction = nz > 1 ? 'none' : 'pan-y';
    p.vp.style.cursor = nz > 1 ? 'grab' : '';
    setZoom(nz);
    if (hideTimer.current !== null) clearTimeout(hideTimer.current);
    hideTimer.current = null;
    setTipKey(null);
  }, [parts]);

  /** Scale by `factor` keeping the box point (px, py) still. */
  const zoomAt = useCallback((factor: number, px: number, py: number) => {
    const { z, x, y } = t.current;
    const nz = clamp(z * factor, 1, MAX_ZOOM);
    apply(nz, px - ((px - x) * nz) / z, py - ((py - y) * nz) / z);
  }, [apply]);

  const zoomCentre = useCallback((factor: number) => {
    const p = parts();
    if (p) zoomAt(factor, p.vp.clientWidth / 2, p.vp.clientHeight / 2);
  }, [parts, zoomAt]);

  /** An outline tip above `point`, or below it when there is no room, kept within the map's width. */
  const placeAtPoint = useCallback(() => {
    const el = tipBox.current;
    if (!el || !box.current) return;
    const w = box.current.getBoundingClientRect().width;
    const { x, y } = point.current;
    const above = y - TIP_GAP - el.offsetHeight;
    el.style.left = `${clamp(x - el.offsetWidth / 2, 0, Math.max(0, w - el.offsetWidth))}px`;
    el.style.top = `${above >= 0 ? above : y + TIP_GAP}px`;
  }, []);

  // Above the row's pins, or below when there is no room, kept within the map's width.
  useLayoutEffect(() => {
    if (tipKey?.startsWith(OUTLINE)) { placeAtPoint(); return; }
    const el = tipBox.current;
    const row = box.current?.querySelector(`[data-pin-row="${tipKey}"]`);
    if (!el || !row || !box.current) return;
    const b = box.current.getBoundingClientRect();
    const pins = [...row.querySelectorAll(PIN)].map((n) => n.getBoundingClientRect()).filter((r) => r.width > 0);
    const top = Math.min(...pins.map((r) => r.top)) - b.top;
    const bottom = Math.max(...pins.map((r) => r.bottom)) - b.top;
    const centre = (Math.min(...pins.map((r) => r.left)) + Math.max(...pins.map((r) => r.right))) / 2 - b.left;
    const above = top - TIP_GAP - el.offsetHeight;
    el.style.left = `${clamp(centre - el.offsetWidth / 2, 0, Math.max(0, b.width - el.offsetWidth))}px`;
    el.style.top = `${above >= 0 ? above : bottom + TIP_GAP}px`;
  }, [tipKey, tips, placeAtPoint]);

  useEffect(() => {
    const p = parts();
    if (!p) return;
    const { vp, layer } = p;
    vp.style.touchAction = 'pan-y';
    layer.setAttribute('data-city-level', String(cityLevel(t.current.z)));
    const local = (e: { clientX: number; clientY: number }) => {
      const r = vp.getBoundingClientRect();
      return { x: e.clientX - r.left - vp.clientLeft, y: e.clientY - r.top - vp.clientTop };
    };
    const pointers = new Map<number, { x: number; y: number }>();

    const rowKey = (el: Element | null) => el?.closest('[data-pin-row]')?.getAttribute('data-pin-row') ?? null;
    const outlineKey = (el: Element | null) => {
      const code = el?.closest('[data-outline]')?.getAttribute('data-outline');
      return code ? `${OUTLINE}${code}` : null;
    };
    const setPoint = (e: { clientX: number; clientY: number }) => {
      const b = box.current?.getBoundingClientRect();
      if (b) point.current = { x: e.clientX - b.left, y: e.clientY - b.top };
    };
    const onHover = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || e.buttons !== 0) return;
      const target = e.target as Element;
      const key = rowKey(target);
      // The gap between two pins of one row keeps that row's tip, and never opens one; off any pin the
      // tip lingers briefly so the pointer can reach it.
      if (target.closest(PIN) && key !== null) { keepTip(); setTipKey(key); return; }
      const shown = shownKey.current;
      const region = outlineKey(target);
      if (shown === null) {
        if (region !== null) { setPoint(e); setTipKey(region); }
        return;
      }
      if (key === shown || region === shown) keepTip();
      else if (hideTimer.current === null) hideTipSoon();
    };
    let mouse = true;
    const onTap = (e: MouseEvent) => {
      if (mouse) return;
      let nearest: Element | null = null;
      let reach = TAP_REACH;
      for (const pin of vp.querySelectorAll(PIN)) {
        const r = pin.getBoundingClientRect();
        if (r.width === 0) continue;
        const d = Math.hypot(e.clientX - (r.left + r.right) / 2, e.clientY - (r.top + r.bottom) / 2);
        if (d <= reach) { reach = d; nearest = pin; }
      }
      const key = rowKey(nearest);
      if (key !== null) { setTipKey(key); return; }
      setPoint(e);
      const next = outlineKey(e.target as Element);
      if (next !== null && next === shownKey.current) placeAtPoint();
      setTipKey(next);
    };
    const onLeave = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && !tipBox.current?.contains(e.relatedTarget as Node | null)) hideTipSoon();
    };
    const onAnyDown = (e: PointerEvent) => {
      mouse = e.pointerType === 'mouse';
      const target = e.target as Node;
      if (!vp.contains(target) && !tipBox.current?.contains(target)) { keepTip(); setTipKey(null); }
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { keepTip(); setTipKey(null); } };

    // Event timestamps share one time origin, so their differences need no clock of our own. The page
    // does not scroll the window: <body> is overflow-hidden and the main pane scrolls (app/layout.tsx).
    // A scroll event does not bubble, so the window hears the pane's only in the capture phase.
    let lastScroll = -Infinity;
    let lastCapture = -Infinity;
    const onScroll = (e: Event) => { lastScroll = e.timeStamp; };
    const onWheel = (e: WheelEvent) => {
      const decision = wheelDecision({
        deltaX: e.deltaX, deltaY: e.deltaY, deltaMode: e.deltaMode,
        ctrlKey: e.ctrlKey, metaKey: e.metaKey, shiftKey: e.shiftKey, z: t.current.z,
        msSinceWindowScroll: e.timeStamp - lastScroll, msSinceCapture: e.timeStamp - lastCapture,
      });
      if (!decision.capture) return; // the page scrolls
      e.preventDefault();
      lastCapture = e.timeStamp;
      if (decision.factor === 1) return;
      const at = local(e);
      zoomAt(decision.factor, at.x, at.y);
    };
    const onDblClick = (e: MouseEvent) => {
      const at = local(e);
      zoomAt(BUTTON_STEP, at.x, at.y);
    };
    const onDown = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      pointers.set(e.pointerId, local(e));
      if (pointers.size === 2 || t.current.z > 1) {
        for (const id of pointers.keys()) {
          try { vp.setPointerCapture(id); } catch { /* the pointer already ended */ }
        }
      }
      if (t.current.z > 1) vp.style.cursor = 'grabbing';
    };
    const onMove = (e: PointerEvent) => {
      const prev = pointers.get(e.pointerId);
      if (!prev) return;
      const now = local(e);
      if (pointers.size === 1) {
        if (t.current.z > 1) apply(t.current.z, t.current.x + now.x - prev.x, t.current.y + now.y - prev.y);
      } else if (pointers.size === 2) {
        const other = [...pointers.entries()].find(([id]) => id !== e.pointerId)![1];
        const before = Math.hypot(prev.x - other.x, prev.y - other.y);
        const after = Math.hypot(now.x - other.x, now.y - other.y);
        if (before > 0) {
          const mid = { x: (now.x + other.x) / 2, y: (now.y + other.y) / 2 };
          const prevMid = { x: (prev.x + other.x) / 2, y: (prev.y + other.y) / 2 };
          // Pan by the midpoint's travel, then scale about the new midpoint.
          const { z, x, y } = t.current;
          const nz = clamp(z * (after / before), 1, MAX_ZOOM);
          const px = x + mid.x - prevMid.x;
          const py = y + mid.y - prevMid.y;
          apply(nz, mid.x - ((mid.x - px) * nz) / z, mid.y - ((mid.y - py) * nz) / z);
        }
      }
      pointers.set(e.pointerId, now);
    };
    const onUp = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      if (pointers.size === 0 && t.current.z > 1) vp.style.cursor = 'grab';
    };
    const resize = new ResizeObserver(() => apply(t.current.z, t.current.x, t.current.y));

    vp.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('scroll', onScroll, { capture: true, passive: true });
    vp.addEventListener('dblclick', onDblClick);
    vp.addEventListener('pointerdown', onDown);
    vp.addEventListener('pointermove', onMove);
    vp.addEventListener('pointerup', onUp);
    vp.addEventListener('pointercancel', onUp);
    vp.addEventListener('pointermove', onHover);
    vp.addEventListener('pointerleave', onLeave);
    vp.addEventListener('click', onTap);
    document.addEventListener('pointerdown', onAnyDown, true);
    document.addEventListener('keydown', onKey);
    resize.observe(vp);
    return () => {
      vp.removeEventListener('wheel', onWheel);
      window.removeEventListener('scroll', onScroll, { capture: true });
      vp.removeEventListener('dblclick', onDblClick);
      vp.removeEventListener('pointerdown', onDown);
      vp.removeEventListener('pointermove', onMove);
      vp.removeEventListener('pointerup', onUp);
      vp.removeEventListener('pointercancel', onUp);
      vp.removeEventListener('pointermove', onHover);
      vp.removeEventListener('pointerleave', onLeave);
      vp.removeEventListener('click', onTap);
      document.removeEventListener('pointerdown', onAnyDown, true);
      document.removeEventListener('keydown', onKey);
      resize.disconnect();
    };
  }, [parts, apply, zoomAt, keepTip, hideTipSoon, placeAtPoint]);

  const btn = 'flex h-9 w-9 items-center justify-center bg-white text-gray-600 hover:bg-gray-50 hover:text-gray-900 disabled:cursor-default disabled:text-gray-300 disabled:hover:bg-white';
  return (
    <div ref={box} data-map-zoom="" className="relative select-none">
      {children}
      <div className="absolute right-2 top-2 flex flex-col gap-2">
        <div className="flex flex-col divide-y divide-gray-200 overflow-hidden rounded-lg border border-gray-200 shadow-sm">
          <button type="button" data-zoom="in" aria-label="Zoom in" title="Zoom in" className={btn}
            disabled={zoom >= MAX_ZOOM} onClick={() => zoomCentre(BUTTON_STEP)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>
          <button type="button" data-zoom="out" aria-label="Zoom out" title="Zoom out" className={btn}
            disabled={zoom <= 1} onClick={() => zoomCentre(1 / BUTTON_STEP)}>
            <Minus className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        {zoom > 1 ? (
          <button type="button" data-zoom="reset" aria-label="Reset zoom" title="Reset zoom"
            className={`${btn} rounded-lg border border-gray-200 shadow-sm`} onClick={() => apply(1, 0, 0)}>
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : null}
      </div>
      {tip ? (
        <div ref={tipBox} data-pin-tip={tipKey}
          onPointerEnter={(e) => { if (e.pointerType === 'mouse') keepTip(); }}
          onPointerLeave={(e) => { if (e.pointerType === 'mouse') hideTipSoon(); }}
          className="absolute left-0 top-0 z-20 w-max max-w-[min(16rem,100%)] rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs text-gray-600 shadow-md">
          <p className="font-medium text-gray-900">{tip.flag ? <span className="mr-1" aria-hidden="true">{tip.flag}</span> : null}{tip.place}</p>
          {tip.lines.map((l) => {
            const body = (
              <>
                <span className="mt-1 h-2 w-2 shrink-0 rounded-full border-2"
                  style={{ borderColor: l.hex, backgroundColor: l.planned ? undefined : l.hex }} />
                <span className="min-w-0 break-words group-hover:underline"><span className="text-gray-900">{l.name}</span> · {l.detail}</span>
              </>
            );
            return l.itemId === undefined ? (
              <p key={l.memberId} className="mt-0.5 flex items-start gap-1.5">{body}</p>
            ) : (
              <Link key={l.memberId} href={`/travel/${l.itemId}`} data-pin-tip-item={l.itemId}
                className="group -mx-1 mt-0.5 flex items-start gap-1.5 rounded px-1 py-0.5 hover:bg-gray-50">
                {body}
              </Link>
            );
          })}
          {tip.plan ? (
            // Nobody went or plans to (owner 2026-12-29): open /travel's Add form with this place on it.
            <button type="button" data-pin-tip-plan={`${tip.plan.kind}-${tip.plan.code}`}
              onClick={() => { const plan = tip.plan!; keepTip(); setTipKey(null); announcePlanPlace(plan); }}
              className="-mx-1 mt-0.5 flex min-h-11 items-center gap-1.5 rounded px-1 py-0.5 text-blue-600 hover:bg-gray-50 hover:underline sm:min-h-0">
              <CalendarPlus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Plan a trip
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
