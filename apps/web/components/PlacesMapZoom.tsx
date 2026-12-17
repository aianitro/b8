'use client';

// Places — zoom and pan for the map (owner 2026-12-16). A thin client wrapper around the server-
// rendered map: it never sees the geometry (PL1-UI7), it only finds the map box (`[data-map]`) and
// the layer inside it (`[data-zoom-layer]`) and moves that layer with a CSS transform.
//
// Ways in: the + / − buttons (zoom about the centre), a trackpad pinch or ctrl/⌘ + wheel (about the
// pointer), a double-click (about the point), two-finger pinch on a phone, and dragging to pan once
// zoomed in. A plain wheel still scrolls the page. While the map is at 1× a one-finger vertical
// swipe still scrolls the page (`touch-action: pan-y`); once zoomed the map takes every touch.
//
// The layer publishes its scale as `--map-z`, so the pins (counter-scaled) keep their fixed size
// and the outlines keep their hairline stroke at any zoom.

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Minus, Plus, RotateCcw } from 'lucide-react';

const MAX_ZOOM = 8;
const BUTTON_STEP = 2;

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

export default function PlacesMapZoom({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const t = useRef({ z: 1, x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);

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
    p.vp.style.touchAction = nz > 1 ? 'none' : 'pan-y';
    p.vp.style.cursor = nz > 1 ? 'grab' : '';
    setZoom(nz);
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

  useEffect(() => {
    const p = parts();
    if (!p) return;
    const { vp } = p;
    vp.style.touchAction = 'pan-y';
    const local = (e: { clientX: number; clientY: number }) => {
      const r = vp.getBoundingClientRect();
      return { x: e.clientX - r.left - vp.clientLeft, y: e.clientY - r.top - vp.clientTop };
    };
    const pointers = new Map<number, { x: number; y: number }>();

    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return; // a plain wheel scrolls the page
      e.preventDefault();
      const at = local(e);
      zoomAt(Math.exp(-e.deltaY * 0.01), at.x, at.y);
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
    vp.addEventListener('dblclick', onDblClick);
    vp.addEventListener('pointerdown', onDown);
    vp.addEventListener('pointermove', onMove);
    vp.addEventListener('pointerup', onUp);
    vp.addEventListener('pointercancel', onUp);
    resize.observe(vp);
    return () => {
      vp.removeEventListener('wheel', onWheel);
      vp.removeEventListener('dblclick', onDblClick);
      vp.removeEventListener('pointerdown', onDown);
      vp.removeEventListener('pointermove', onMove);
      vp.removeEventListener('pointerup', onUp);
      vp.removeEventListener('pointercancel', onUp);
      resize.disconnect();
    };
  }, [parts, apply, zoomAt]);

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
    </div>
  );
}
