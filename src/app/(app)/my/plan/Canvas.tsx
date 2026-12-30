"use client";

import { useEffect, useRef, useState } from "react";
import { bounds, type Pt } from "@/lib/housePlan";
import { PlanDefs } from "./PlanSvg";

/** 그림을 화면에 놓는 자리: 화면 = (mm - x) × k */
export type View = { x: number; y: number; k: number };
/** 끌기: move는 시작한 곳부터의 거리와 지금 자리, end의 false는 두 손가락이 닿아 그만둔 것 */
export type Grab = { move: (dx: number, dy: number, at: Pt) => void; end: (done: boolean) => void };

type Props = {
  /** 처음에 다 보이게 맞출 점들. fitKey가 바뀌면 다시 맞춰요 */
  points: Pt[];
  fitKey: string;
  className?: string;
  label: string;
  /** 보기만 할 때는 위아래로 밀면 화면이 넘어가게 둬요 */
  scrollPage?: boolean;
  /** 그리는 동안에는 방이 늘어도 보던 자리를 그대로 둬요 */
  steady?: boolean;
  onTap: (hit: string, at: Pt, k: number) => void;
  /** 잡은 것을 끌 수 있으면 돌려줘요. null이면 그림이 밀려요 */
  onGrab?: (hit: string, at: Pt, k: number, mouse: boolean) => Grab | null;
  children: (v: View) => React.ReactNode;
  overlay?: (fit: () => void) => React.ReactNode;
};

const hitOf = (e: React.PointerEvent) => (e.target as Element).closest<SVGElement>("[data-hit]")?.dataset.hit ?? "";

export function Canvas({ points, fitKey, className, label, scrollPage, steady, onTap, onGrab, children, overlay }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  // 손으로 옮기기 전에는 늘 화면에 맞춰요
  const [moved, setMoved] = useState<{ key: string; v: View } | null>(null);
  const touches = useRef(new Map<number, { x: number; y: number }>());
  const act = useRef<{ hit: string; start: Pt; from: { x: number; y: number }; v: View; grab: Grab | null; far: boolean } | null>(null);

  useEffect(() => {
    const el = box.current!;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const [held, setHeld] = useState<{ key: string; size: typeof size; v: View } | null>(null);
  let fitted = size && fitTo(points, size.w, size.h);
  if (steady && fitted) {
    if (held?.key === fitKey && held.size === size) fitted = held.v;
    else setHeld({ key: fitKey, size, v: fitted });
  }
  const v = moved?.key === fitKey ? moved.v : fitted;
  const latest = useRef(v);
  // 두 손가락의 움직임은 한 번에 두 개씩 와서, 다시 그려지기 전에도 방금 값에서 이어 셈해요
  const setView = (next: View) => {
    latest.current = next;
    setMoved({ key: fitKey, v: next });
  };
  useEffect(() => {
    latest.current = v;
  });

  // 휠은 페이지가 함께 밀리지 않게 직접 받아요
  useEffect(() => {
    const el = box.current!;
    const wheel = (e: WheelEvent) => {
      const cur = latest.current;
      if (!cur || (scrollPage && !e.ctrlKey && !e.metaKey)) return;
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const next = zoom(cur, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016)), e.clientX - r.left, e.clientY - r.top);
      latest.current = next;
      setMoved({ key: fitKey, v: next });
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [fitKey, scrollPage]);

  const point = (e: React.PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const mm = (p: { x: number; y: number }, w: View): Pt => [p.x / w.k + w.x, p.y / w.k + w.y];

  function down(e: React.PointerEvent) {
    if (!v || (e.pointerType === "mouse" && e.button !== 0)) return;
    const p = point(e);
    touches.current.set(e.pointerId, p);
    box.current!.setPointerCapture(e.pointerId);
    if (touches.current.size > 1) {
      act.current?.grab?.end(false);
      act.current = null;
      return;
    }
    const hit = hitOf(e), start = mm(p, v);
    act.current = { hit, start, from: p, v, grab: onGrab?.(hit, start, v.k, e.pointerType === "mouse") ?? null, far: false };
  }
  function move(e: React.PointerEvent) {
    const was = touches.current.get(e.pointerId), cur = latest.current;
    if (!was || !cur) return;
    const p = point(e);
    if (touches.current.size === 2) {
      const other = [...touches.current].find(([id]) => id !== e.pointerId)![1];
      const a = Math.hypot(was.x - other.x, was.y - other.y) || 1, b = Math.hypot(p.x - other.x, p.y - other.y);
      const mid = { x: (p.x + other.x) / 2, y: (p.y + other.y) / 2 };
      const z = zoom(cur, b / a, mid.x, mid.y);
      setView({ ...z, x: z.x - (p.x - was.x) / 2 / z.k, y: z.y - (p.y - was.y) / 2 / z.k });
      touches.current.set(e.pointerId, p);
      return;
    }
    touches.current.set(e.pointerId, p);
    const a = act.current;
    if (!a) return;
    const dx = p.x - a.from.x, dy = p.y - a.from.y;
    if (!a.far && Math.hypot(dx, dy) < 6) return;
    a.far = true;
    if (a.grab) a.grab.move(dx / a.v.k, dy / a.v.k, mm(p, a.v));
    else if (!scrollPage || moved?.key === fitKey) setView({ ...a.v, x: a.v.x - dx / a.v.k, y: a.v.y - dy / a.v.k });
  }
  function up(e: React.PointerEvent, cancelled = false) {
    if (!touches.current.delete(e.pointerId)) return;
    const a = act.current;
    if (touches.current.size || !a) return;
    act.current = null;
    if (a.far) a.grab?.end(!cancelled);
    else {
      a.grab?.end(false);
      if (!cancelled) onTap(a.hit, a.start, a.v.k);
    }
  }

  return (
    <div
      ref={box}
      className={className}
      style={{ touchAction: scrollPage && moved?.key !== fitKey ? "pan-y" : "none" }}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={(e) => up(e)}
      onPointerCancel={(e) => up(e, true)}
      onContextMenu={(e) => e.preventDefault()}
    >
      {v && size && (
        <svg width={size.w} height={size.h} role="img" aria-label={label} className="absolute inset-0 select-none" data-testid="plan-svg" data-view={`${v.x},${v.y},${v.k}`}>
          <PlanDefs />
          <g transform={`scale(${v.k}) translate(${-v.x} ${-v.y})`}>{children(v)}</g>
        </svg>
      )}
      {overlay && <div onPointerDown={(e) => e.stopPropagation()}>{overlay(() => { setMoved(null); setHeld(null); })}</div>}
    </div>
  );
}

function fitTo(points: Pt[], w: number, h: number): View {
  const b = points.length ? bounds(points) : { x0: -5000, y0: -4000, x1: 5000, y1: 4000 };
  const k = Math.min((w - 36) / Math.max(1000, b.x1 - b.x0), (h - 36) / Math.max(1000, b.y1 - b.y0));
  return { k, x: (b.x0 + b.x1) / 2 - w / 2 / k, y: (b.y0 + b.y1) / 2 - h / 2 / k };
}
function zoom(v: View, by: number, px: number, py: number): View {
  const k = Math.min(1, Math.max(0.003, v.k * by));
  return { k, x: v.x + px / v.k - px / k, y: v.y + py / v.k - py / k };
}
